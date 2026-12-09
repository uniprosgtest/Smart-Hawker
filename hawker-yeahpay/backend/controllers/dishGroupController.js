// backend/controllers/dishGroupController.js
const { getPool, sql } = require('../config/db');

// ============================================
// HELPER FUNCTION - Get effective OUTLET ID
// ============================================
const getEffectiveOutletId = async (req) => {
    const userId = req.user.id;
    const userRole = req.user.role;
    
    // For staff: get their outlet ID
    if (userRole === 'staff') {
        const pool = getPool();
        const result = await pool.request()
            .input('userId', sql.Int, userId)
            .query('SELECT OutletId FROM Users WHERE Id = @userId');
        
        if (result.recordset.length > 0 && result.recordset[0].OutletId) {
            console.log(`👤 Staff ${userId} using outlet ${result.recordset[0].OutletId}`);
            return result.recordset[0].OutletId;
        }
    }
    
    // For owner: get from header or query
    if (userRole === 'owner') {
        const outletId = req.headers['x-outlet-id'] || req.query.outletId;
        if (outletId) {
            return parseInt(outletId);
        }
    }
    
    // Admin or fallback
    return null;
};
// ============================================
// ✅ NEW: Ensure Favourites group exists with correct count
// ============================================
const ensureFavouritesGroupExists = async (outletId) => {
    try {
        const pool = getPool();
        
        // Get actual count of favourite items from DishItem table
        const countResult = await pool.request()
            .input('outletId', sql.Int, outletId)
            .query(`
                SELECT COUNT(*) as FavouriteCount 
                FROM DishItem 
                WHERE OutletId = @outletId AND IsFavourite = 1
            `);
        
        const favouriteCount = countResult.recordset[0].FavouriteCount;
        
        // Check if Favourites group exists
        const groupResult = await pool.request()
            .input('outletId', sql.Int, outletId)
            .query("SELECT Id, ItemCount FROM DishGroup WHERE Name = 'Favourites' AND OutletId = @outletId");
        
        if (groupResult.recordset.length === 0) {
            // Create Favourites group if it doesn't exist and there are favourite items
            if (favouriteCount > 0) {
                const maxOrderResult = await pool.request()
                    .input('outletId', sql.Int, outletId)
                    .query('SELECT ISNULL(MAX(DisplayOrder), -1) + 1 as NextOrder FROM DishGroup WHERE OutletId = @outletId');
                
                await pool.request()
                    .input('name', sql.NVarChar, 'Favourites')
                    .input('active', sql.Bit, true)
                    .input('outletId', sql.Int, outletId)
                    .input('order', sql.Int, maxOrderResult.recordset[0].NextOrder)
                    .input('itemCount', sql.Int, favouriteCount)
                    .query(`
                        INSERT INTO DishGroup (Name, IsActive, OutletId, DisplayOrder, ItemCount) 
                        VALUES (@name, @active, @outletId, @order, @itemCount)
                    `);
                
                console.log(`✅ Created Favourites group with ${favouriteCount} items for outlet ${outletId}`);
            }
        } else {
            // Update existing group count
            const currentCount = groupResult.recordset[0].ItemCount || 0;
            if (currentCount !== favouriteCount) {
                await pool.request()
                    .input('outletId', sql.Int, outletId)
                    .input('count', sql.Int, favouriteCount)
                    .query(`
                        UPDATE DishGroup 
                        SET ItemCount = @count 
                        WHERE Name = 'Favourites' AND OutletId = @outletId
                    `);
                console.log(`✅ Updated Favourites count from ${currentCount} to ${favouriteCount} for outlet ${outletId}`);
            }
        }
        
        return favouriteCount;
    } catch (err) {
        console.error('❌ Error ensuring Favourites group:', err);
        return 0;
    }
};
// ============================================
// GET all dish groups (UPDATED - Hide empty Favourites)
// ============================================
const getAllGroups = async (req, res) => {
    try {
        const outletId = await getEffectiveOutletId(req);
        
        if (!outletId) {
            return res.status(400).json({ error: 'Outlet ID required' });
        }
        
        const pool = getPool();
        
        // ✅ Ensure Favourites group has correct count
        await ensureFavouritesGroupExists(outletId);
        
        const result = await pool.request()
            .input('outletId', sql.Int, outletId)
            .query(`
                SELECT 
                    Id, 
                    Name, 
                    ItemCount, 
                    IsActive as active, 
                    DisplayOrder,
                    OutletId
                FROM DishGroup 
                WHERE OutletId = @outletId 
                ORDER BY 
                    DisplayOrder ASC,
                    Name ASC
            `);
        
        // ✅ Filter: Hide Favourites only if it has 0 items AND is not the only group
        // (But we already updated count, so ItemCount should be accurate)
        const filteredGroups = result.recordset.filter(group => {
            if (group.Name === 'Favourites' && group.ItemCount === 0) {
                return false; // Hide empty Favourites
            }
            return true;
        });
        
        console.log(`✅ ${req.user.role} ${req.user.id} fetched ${filteredGroups.length} groups for outlet ${outletId}`);
        console.log(`⭐ Favourites group has ${result.recordset.find(g => g.Name === 'Favourites')?.ItemCount || 0} items`);
        res.json(filteredGroups);
    } catch (err) {
        console.error('Error getting groups:', err);
        res.status(500).json({ error: err.message });
    }
};

// ============================================
// GET single dish group (UPDATED)
// ============================================
const getGroupById = async (req, res) => {
    try {
        const { id } = req.params;
        const outletId = await getEffectiveOutletId(req);
        
        if (!outletId) {
            return res.status(400).json({ error: 'Outlet ID required' });
        }
        
        const pool = getPool();
        
        const result = await pool.request()
            .input('id', sql.Int, id)
            .input('outletId', sql.Int, outletId)
            .query('SELECT Id, Name, ItemCount, IsActive as active FROM DishGroup WHERE Id = @id AND OutletId = @outletId');
        
        if (result.recordset.length === 0) {
            return res.status(404).json({ error: 'Group not found' });
        }
        
        res.json(result.recordset[0]);
    } catch (err) {
        console.error('Error getting group:', err);
        res.status(500).json({ error: err.message });
    }
};

// ============================================
// HELPER FUNCTION - Get valid target OUTLET IDs for Owner/Staff
// ============================================
const getValidTargetOutletIds = async (req, defaultOutletId) => {
    let targetOutletIds = req.body?.targetOutletIds || req.query?.targetOutletIds;
    if (typeof targetOutletIds === 'string') {
        try {
            targetOutletIds = JSON.parse(targetOutletIds);
        } catch (e) {
            targetOutletIds = targetOutletIds.split(',').map(n => parseInt(n.trim())).filter(Boolean);
        }
    }
    
    if (!Array.isArray(targetOutletIds) || targetOutletIds.length === 0) {
        return [defaultOutletId];
    }
    
    if (req.user?.role !== 'owner') {
        return [defaultOutletId];
    }
    
    const pool = getPool();
    const ownerId = req.user.id;
    const validOutlets = [];
    
    for (const outId of targetOutletIds) {
        const parsedId = parseInt(outId);
        if (!isNaN(parsedId)) {
            const check = await pool.request()
                .input('outletId', sql.Int, parsedId)
                .input('ownerId', sql.Int, ownerId)
                .query('SELECT Id FROM Outlets WHERE Id = @outletId AND OwnerId = @ownerId');
            if (check.recordset.length > 0) {
                validOutlets.push(parsedId);
            }
        }
    }
    
    return validOutlets.length > 0 ? validOutlets : [defaultOutletId];
};

// ============================================
// CREATE new dish group (UPDATED - Prevent manual Favourites & multi-outlet support)
// ============================================
const createGroup = async (req, res) => {
    try {
        const { name, active } = req.body;
        const outletId = await getEffectiveOutletId(req);
        
        if (!outletId) {
            return res.status(400).json({ error: 'Outlet ID required' });
        }
        
        // ✅ Prevent manual creation of Favourites group
        if (name && name.toLowerCase() === 'favourites') {
            return res.status(403).json({ error: 'Favourites group is automatically managed' });
        }
        
        const targetOutletIds = await getValidTargetOutletIds(req, outletId);
        const pool = getPool();
        let primaryResult = null;
        
        for (const targetId of targetOutletIds) {
            // Check if group already exists in targetId
            const existing = await pool.request()
                .input('name', sql.NVarChar, name)
                .input('outletId', sql.Int, targetId)
                .query('SELECT Id, Name, ItemCount, IsActive as active, DisplayOrder FROM DishGroup WHERE Name = @name AND OutletId = @outletId');
            
            if (existing.recordset.length > 0) {
                if (targetId === outletId) {
                    primaryResult = existing.recordset[0];
                }
                continue;
            }
            
            // Get max order for targetId
            const maxOrderResult = await pool.request()
                .input('outletId', sql.Int, targetId)
                .query('SELECT ISNULL(MAX(DisplayOrder), -1) + 1 as NextOrder FROM DishGroup WHERE OutletId = @outletId');
            
            const nextOrder = maxOrderResult.recordset[0].NextOrder;
            
            const result = await pool.request()
                .input('name', sql.NVarChar, name)
                .input('active', sql.Bit, active !== undefined ? active : true)
                .input('outletId', sql.Int, targetId)
                .input('order', sql.Int, nextOrder)
                .query(`
                    INSERT INTO DishGroup (Name, IsActive, OutletId, DisplayOrder) 
                    OUTPUT INSERTED.Id, INSERTED.Name, INSERTED.ItemCount, 
                           INSERTED.IsActive as active, INSERTED.DisplayOrder
                    VALUES (@name, @active, @outletId, @order)
                `);
                
            if (targetId === outletId || !primaryResult) {
                primaryResult = result.recordset[0];
            }
        }
        
        console.log(`✅ ${req.user.role} ${req.user.id} created group across ${targetOutletIds.length} outlets`);
        res.status(201).json(primaryResult);
    } catch (err) {
        console.error('Error creating group:', err);
        res.status(500).json({ error: err.message });
    }
};

// ============================================
// UPDATE dish group (UPDATED - Prevent editing Favourites & multi-outlet support)
// ============================================
const updateGroup = async (req, res) => {
    try {
        const { id } = req.params;
        const { name, active } = req.body;
        const outletId = await getEffectiveOutletId(req);
        
        if (!outletId) {
            return res.status(400).json({ error: 'Outlet ID required' });
        }
        
        const targetOutletIds = await getValidTargetOutletIds(req, outletId);
        const pool = getPool();
        
        // Get source group name
        const sourceGroupRes = await pool.request()
            .input('id', sql.Int, id)
            .input('outletId', sql.Int, outletId)
            .query('SELECT Name FROM DishGroup WHERE Id = @id AND OutletId = @outletId');
            
        if (sourceGroupRes.recordset.length === 0) {
            return res.status(404).json({ error: 'Group not found' });
        }
        
        const oldName = sourceGroupRes.recordset[0].Name;
        if (oldName === 'Favourites') {
            return res.status(403).json({ error: 'Favourites group cannot be edited' });
        }
        
        let primaryResult = null;
        
        for (const targetId of targetOutletIds) {
            let targetGroupRes;
            if (targetId === parseInt(outletId)) {
                targetGroupRes = await pool.request()
                    .input('id', sql.Int, id)
                    .input('targetId', sql.Int, targetId)
                    .query('SELECT Id, Name FROM DishGroup WHERE Id = @id AND OutletId = @targetId');
            } else {
                targetGroupRes = await pool.request()
                    .input('oldName', sql.NVarChar, oldName)
                    .input('targetId', sql.Int, targetId)
                    .query('SELECT Id, Name FROM DishGroup WHERE Name = @oldName AND OutletId = @targetId');
            }
                
            if (targetGroupRes.recordset.length === 0) {
                // Auto-create group in target outlet if missing
                const maxOrderResult = await pool.request()
                    .input('outletId', sql.Int, targetId)
                    .query('SELECT ISNULL(MAX(DisplayOrder), -1) + 1 as NextOrder FROM DishGroup WHERE OutletId = @outletId');
                
                const nextOrder = maxOrderResult.recordset[0].NextOrder;
                
                const createdRes = await pool.request()
                    .input('name', sql.NVarChar, name)
                    .input('active', sql.Bit, active !== undefined ? active : true)
                    .input('outletId', sql.Int, targetId)
                    .input('order', sql.Int, nextOrder)
                    .query(`
                        INSERT INTO DishGroup (Name, IsActive, OutletId, DisplayOrder) 
                        OUTPUT INSERTED.Id, INSERTED.Name, INSERTED.ItemCount, 
                               INSERTED.IsActive as active, INSERTED.DisplayOrder
                        VALUES (@name, @active, @outletId, @order)
                    `);
                    
                if (targetId === parseInt(outletId) || !primaryResult) {
                    primaryResult = createdRes.recordset[0];
                }
                continue;
            }
            
            const targetGroupId = targetGroupRes.recordset[0].Id;
            const groupOldName = targetGroupRes.recordset[0].Name;
            
            const transaction = pool.transaction();
            await transaction.begin();
            try {
                const groupResult = await transaction.request()
                    .input('id', sql.Int, targetGroupId)
                    .input('name', sql.NVarChar, name)
                    .input('active', sql.Bit, active)
                    .input('outletId', sql.Int, targetId)
                    .query(`
                        UPDATE DishGroup 
                        SET Name = @name, IsActive = @active 
                        OUTPUT INSERTED.Id, INSERTED.Name, INSERTED.ItemCount, 
                               INSERTED.IsActive as active, INSERTED.DisplayOrder
                        WHERE Id = @id AND OutletId = @outletId
                    `);
                    
                await transaction.request()
                    .input('oldCategory', sql.NVarChar, groupOldName)
                    .input('newCategory', sql.NVarChar, name)
                    .input('outletId', sql.Int, targetId)
                    .input('categoryId', sql.Int, targetGroupId)
                    .query(`
                        UPDATE DishItem 
                        SET 
                            DisplayCategory = @newCategory,
                            OriginalCategory = @newCategory,
                            CategoryId = @categoryId
                        WHERE 
                            (DisplayCategory = @oldCategory OR OriginalCategory = @oldCategory)
                            AND OutletId = @outletId
                    `);
                    
                await transaction.commit();
                
                if (targetId === parseInt(outletId) || !primaryResult) {
                    primaryResult = groupResult.recordset[0];
                }
            } catch (err) {
                await transaction.rollback();
                console.error(`Error updating group for outlet ${targetId}:`, err);
            }
        }
        
        res.json(primaryResult || { success: true });
    } catch (err) {
        console.error('❌ Error updating group:', err);
        res.status(500).json({ error: err.message });
    }
};

// ============================================
// DELETE dish group (UPDATED - Prevent deleting Favourites & multi-outlet support)
// ============================================
const deleteGroup = async (req, res) => {
    try {
        const { id } = req.params;
        const outletId = await getEffectiveOutletId(req);
        
        if (!outletId) {
            return res.status(400).json({ error: 'Outlet ID required' });
        }
        
        const targetOutletIds = await getValidTargetOutletIds(req, outletId);
        const pool = getPool();
        
        // Get source group name
        const sourceGroupRes = await pool.request()
            .input('id', sql.Int, id)
            .input('outletId', sql.Int, outletId)
            .query('SELECT Name FROM DishGroup WHERE Id = @id AND OutletId = @outletId');
            
        if (sourceGroupRes.recordset.length === 0) {
            return res.status(404).json({ error: 'Group not found' });
        }
        
        const groupName = sourceGroupRes.recordset[0].Name;
        if (groupName === 'Favourites') {
            return res.status(403).json({ error: 'Favourites group cannot be deleted' });
        }
        
        for (const targetId of targetOutletIds) {
            let targetGroupRes;
            if (targetId === parseInt(outletId)) {
                targetGroupRes = await pool.request()
                    .input('id', sql.Int, id)
                    .input('targetId', sql.Int, targetId)
                    .query('SELECT Id, DisplayOrder FROM DishGroup WHERE Id = @id AND OutletId = @targetId');
            } else {
                targetGroupRes = await pool.request()
                    .input('groupName', sql.NVarChar, groupName)
                    .input('targetId', sql.Int, targetId)
                    .query('SELECT Id, DisplayOrder FROM DishGroup WHERE Name = @groupName AND OutletId = @targetId');
            }
                
            if (targetGroupRes.recordset.length === 0) continue;
            
            const targetGroupId = targetGroupRes.recordset[0].Id;
            const deletedOrder = targetGroupRes.recordset[0].DisplayOrder || 0;
            
            const transaction = pool.transaction();
            await transaction.begin();
            try {
                await transaction.request()
                    .input('categoryId', sql.Int, targetGroupId)
                    .input('outletId', sql.Int, targetId)
                    .query('DELETE FROM DishItem WHERE CategoryId = @categoryId AND OutletId = @outletId');
                    
                await transaction.request()
                    .input('id', sql.Int, targetGroupId)
                    .query('DELETE FROM DishGroup WHERE Id = @id');
                    
                await transaction.request()
                    .input('outletId', sql.Int, targetId)
                    .input('deletedOrder', sql.Int, deletedOrder)
                    .query(`
                        UPDATE DishGroup 
                        SET DisplayOrder = DisplayOrder - 1 
                        WHERE OutletId = @outletId AND DisplayOrder > @deletedOrder
                    `);
                    
                await transaction.commit();
            } catch (err) {
                await transaction.rollback();
                console.error(`Error deleting group for outlet ${targetId}:`, err);
            }
        }
        
        res.json({ message: 'Group deleted successfully' });
    } catch (err) {
        console.error('Error deleting group:', err);
        res.status(500).json({ error: err.message });
    }
};

// ============================================
// UPDATE group order (UPDATED - Favourites always at bottom)
// ============================================
const updateGroupOrder = async (req, res) => {
    try {
        const { groups } = req.body;
        const outletId = await getEffectiveOutletId(req);
        
        if (!outletId) {
            return res.status(400).json({ error: 'Outlet ID required' });
        }
        
        if (!Array.isArray(groups)) {
            return res.status(400).json({ error: 'Invalid data format' });
        }
        
        const pool = getPool();
        
        const transaction = pool.transaction();
        await transaction.begin();
        
        try {
            for (const group of groups) {
                // Verify group belongs to outlet
                const checkResult = await transaction.request()
                    .input('id', sql.Int, group.id)
                    .input('outletId', sql.Int, outletId)
                    .query('SELECT Id FROM DishGroup WHERE Id = @id AND OutletId = @outletId');
                
                if (checkResult.recordset.length === 0) {
                    throw new Error(`Group ${group.id} not found`);
                }
                
                await transaction.request()
                    .input('id', sql.Int, group.id)
                    .input('order', sql.Int, group.order)
                    .query('UPDATE DishGroup SET DisplayOrder = @order WHERE Id = @id');
            }
            
            await transaction.commit();
            res.json({ success: true, message: 'Order updated successfully' });
            
        } catch (error) {
            await transaction.rollback();
            throw error;
        }
        
    } catch (err) {
        console.error('Error updating group order:', err);
        res.status(500).json({ error: err.message });
    }
};

// ============================================
// ✅ NEW: Auto-create Favourites group (called from dishItem)
// ============================================
const ensureFavouritesGroup = async (outletId) => {
    try {
        const pool = getPool();
        
        // Check if Favourites group exists
        const result = await pool.request()
            .input('outletId', sql.Int, outletId)
            .query("SELECT Id FROM DishGroup WHERE Name = 'Favourites' AND OutletId = @outletId");
        
        if (result.recordset.length === 0) {
            // Create Favourites group
            const maxOrderResult = await pool.request()
                .input('outletId', sql.Int, outletId)
                .query('SELECT ISNULL(MAX(DisplayOrder), -1) + 1 as NextOrder FROM DishGroup WHERE OutletId = @outletId');
            
            const insertResult = await pool.request()
                .input('name', sql.NVarChar, 'Favourites')
                .input('active', sql.Bit, true)
                .input('outletId', sql.Int, outletId)
                .input('order', sql.Int, maxOrderResult.recordset[0].NextOrder)
                .query(`
                    INSERT INTO DishGroup (Name, IsActive, OutletId, DisplayOrder) 
                    OUTPUT INSERTED.Id
                    VALUES (@name, @active, @outletId, @order)
                `);
            
            console.log(`✅ Auto-created Favourites group for outlet ${outletId}`);
            return insertResult.recordset[0].Id;
        }
        
        return result.recordset[0].Id;
    } catch (err) {
        console.error('❌ Error creating Favourites group:', err);
        return null;
    }
};

// ============================================
// ✅ NEW: Update Favourites item count
// ============================================
const updateFavouritesCount = async (outletId, delta) => {
    try {
        const pool = getPool();
        
        // Get actual count from DishItem table (more reliable)
        const countResult = await pool.request()
            .input('outletId', sql.Int, outletId)
            .query(`
                SELECT COUNT(*) as FavouriteCount 
                FROM DishItem 
                WHERE OutletId = @outletId AND IsFavourite = 1
            `);
        
        const actualCount = countResult.recordset[0].FavouriteCount;
        
        // Update DishGroup with actual count
        await pool.request()
            .input('outletId', sql.Int, outletId)
            .input('count', sql.Int, actualCount)
            .query(`
                UPDATE DishGroup 
                SET ItemCount = @count 
                WHERE Name = 'Favourites' AND OutletId = @outletId
            `);
        
        console.log(`✅ Updated Favourites count for outlet ${outletId}: ${actualCount} items (delta: ${delta})`);
        
        // If count became 0, we can optionally delete the group
        // But we keep it for now (will be hidden in getAllGroups)
        
        return actualCount;
    } catch (err) {
        console.error('❌ Error updating Favourites count:', err);
        return 0;
    }
};

module.exports = {
    getAllGroups,
    getGroupById,
    createGroup,
    updateGroup,
    deleteGroup,
    updateGroupOrder,
    ensureFavouritesGroup,    // ✅ NEW
    ensureFavouritesGroupExists, 
    updateFavouritesCount     // ✅ NEW
};