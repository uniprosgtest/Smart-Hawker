// backend/controllers/dishItemController.js
const { getPool, sql } = require('../config/db');
const { ensureFavouritesGroup, updateFavouritesCount } = require('./dishGroupController');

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
// GET all dish items (UPDATED with isFavourite)
// ============================================
const getAllItems = async (req, res) => {
    try {
        const outletId = await getEffectiveOutletId(req);
        
        if (!outletId) {
            return res.status(400).json({ error: 'Outlet ID required' });
        }
        
        const pool = getPool();
        
        const result = await pool.request()
            .input('outletId', sql.Int, outletId)
            .query(`
                SELECT 
                    d.Id, 
                    d.Name, 
                    d.Price, 
                    d.ImageUrl as imageUri, 
                    d.CategoryId, 
                    d.OriginalName, 
                    d.OriginalCategory,
                    d.DisplayCategory, 
                    d.IsActive,
                    d.IsOpenPrice,
                    d.IsFavourite,
                    g.Name as categoryName
                FROM DishItem d
                LEFT JOIN DishGroup g ON d.CategoryId = g.Id AND g.OutletId = @outletId
                WHERE d.OutletId = @outletId
                ORDER BY d.Id
            `);
        
        console.log(`✅ ${req.user.role} ${req.user.id} fetched ${result.recordset.length} items for outlet ${outletId}`);
        
        const openPriceCount = result.recordset.filter(item => item.IsOpenPrice).length;
        const favouriteCount = result.recordset.filter(item => item.IsFavourite).length;
        if (openPriceCount > 0) {
            console.log(`📊 Found ${openPriceCount} open price items`);
        }
        if (favouriteCount > 0) {
            console.log(`⭐ Found ${favouriteCount} favourite items`);
        }
        
        res.json(result.recordset);
    } catch (err) {
        console.error('Error getting items:', err);
        res.status(500).json({ error: err.message });
    }
};

// ============================================
// GET items by category (UPDATED)
// ============================================
const getItemsByCategory = async (req, res) => {
    try {
        const { categoryId } = req.params;
        const outletId = await getEffectiveOutletId(req);
        
        if (!outletId) {
            return res.status(400).json({ error: 'Outlet ID required' });
        }
        
        const pool = getPool();
        
        // ✅ Get category name to check if it's Favourites
        const categoryCheck = await pool.request()
            .input('categoryId', sql.Int, categoryId)
            .input('outletId', sql.Int, outletId)
            .query('SELECT Id, Name FROM DishGroup WHERE Id = @categoryId AND OutletId = @outletId');
        
        if (categoryCheck.recordset.length === 0) {
            return res.status(404).json({ error: 'Category not found' });
        }
        
        const categoryName = categoryCheck.recordset[0].Name;
        
        let result;
        
        // ✅ If category is Favourites, query by IsFavourite flag (not by CategoryId)
        if (categoryName === 'Favourites') {
            console.log(`⭐ Fetching Favourites items for outlet ${outletId}`);
            
            result = await pool.request()
                .input('outletId', sql.Int, outletId)
                .query(`
                    SELECT 
                        d.Id, 
                        d.Name, 
                        d.Price, 
                        d.ImageUrl as imageUri,
                        d.OriginalName, 
                        d.OriginalCategory, 
                        d.DisplayCategory,
                        d.IsFavourite,
                        d.CategoryId as originalCategoryId
                    FROM DishItem d
                    WHERE d.OutletId = @outletId 
                      AND d.IsFavourite = 1 
                      AND d.IsActive = 1
                    ORDER BY d.Name
                `);
            
            console.log(`⭐ Found ${result.recordset.length} favourite items`);
        } else {
            // ✅ Normal category - query by CategoryId
            result = await pool.request()
                .input('categoryId', sql.Int, categoryId)
                .input('outletId', sql.Int, outletId)
                .query(`
                    SELECT 
                        d.Id, 
                        d.Name, 
                        d.Price, 
                        d.ImageUrl as imageUri,
                        d.OriginalName, 
                        d.OriginalCategory, 
                        d.DisplayCategory,
                        d.IsFavourite
                    FROM DishItem d
                    WHERE d.CategoryId = @categoryId 
                      AND d.OutletId = @outletId 
                      AND d.IsActive = 1
                    ORDER BY d.Name
                `);
        }
        
        res.json(result.recordset);
        
    } catch (err) {
        console.error('Error getting items by category:', err);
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

// Helper: find or create category in a specific outlet by name
const findOrCreateCategoryInOutlet = async (pool, outletId, categoryName) => {
    let catRes = await pool.request()
        .input('name', sql.NVarChar, categoryName)
        .input('outletId', sql.Int, outletId)
        .query('SELECT Id FROM DishGroup WHERE Name = @name AND OutletId = @outletId');
        
    if (catRes.recordset.length > 0) {
        return catRes.recordset[0].Id;
    }
    
    const maxOrderRes = await pool.request()
        .input('outletId', sql.Int, outletId)
        .query('SELECT ISNULL(MAX(DisplayOrder), -1) + 1 as NextOrder FROM DishGroup WHERE OutletId = @outletId');
        
    const nextOrder = maxOrderRes.recordset[0].NextOrder;
    
    const insertRes = await pool.request()
        .input('name', sql.NVarChar, categoryName)
        .input('active', sql.Bit, true)
        .input('outletId', sql.Int, outletId)
        .input('order', sql.Int, nextOrder)
        .query(`
            INSERT INTO DishGroup (Name, IsActive, OutletId, DisplayOrder)
            OUTPUT INSERTED.Id
            VALUES (@name, @active, @outletId, @order)
        `);
        
    return insertRes.recordset[0].Id;
};

// ============================================
// CREATE new dish item (UPDATED with isFavourite & multi-outlet support)
// ============================================
const createItem = async (req, res) => {
    try {
        const { 
            name, price, category, 
            originalName, originalCategory, displayCategory,
            isOpenPrice,
            isFavourite
        } = req.body;
        
        const outletId = req.outletId;
        
        if (!outletId) {
            return res.status(400).json({ 
                error: 'OUTLET_REQUIRED', 
                message: 'Please select an outlet' 
            });
        }
        
        const targetOutletIds = await getValidTargetOutletIds(req, outletId);
        const imageUrl = req.file ? `/uploads/${req.file.filename}` : (req.body?.imageUrl || req.body?.imageUri || null);
        const pool = getPool();
        
        // Get source category name
        const sourceCatRes = await pool.request()
            .input('categoryId', sql.Int, category)
            .input('outletId', sql.Int, outletId)
            .query('SELECT Name FROM DishGroup WHERE Id = @categoryId AND OutletId = @outletId');
            
        let sourceCatName = sourceCatRes.recordset.length > 0 ? sourceCatRes.recordset[0].Name : null;
        if (!sourceCatName) {
            // Check by id without outlet constraint fallback
            const fallbackCat = await pool.request()
                .input('categoryId', sql.Int, category)
                .query('SELECT Name FROM DishGroup WHERE Id = @categoryId');
            if (fallbackCat.recordset.length > 0) {
                sourceCatName = fallbackCat.recordset[0].Name;
            }
        }
        
        if (!sourceCatName) {
            return res.status(403).json({ error: 'Category not found' });
        }
        
        const finalPrice = isOpenPrice === 'true' || isOpenPrice === true ? 0 : parseFloat(price);
        const finalIsFavourite = isFavourite === 'true' || isFavourite === true;
        let primaryResult = null;
        
        for (const targetId of targetOutletIds) {
            const targetCatId = await findOrCreateCategoryInOutlet(pool, targetId, sourceCatName);
            
            const result = await pool.request()
                .input('name', sql.NVarChar, name)
                .input('price', sql.Decimal(10,2), finalPrice)
                .input('isOpenPrice', sql.Bit, isOpenPrice === 'true' || isOpenPrice === true)
                .input('isFavourite', sql.Bit, finalIsFavourite)
                .input('categoryId', sql.Int, targetCatId)
                .input('imageUrl', sql.NVarChar, imageUrl)
                .input('originalName', sql.NVarChar, originalName || name)
                .input('originalCategory', sql.NVarChar, originalCategory || sourceCatName)
                .input('displayCategory', sql.NVarChar, displayCategory || sourceCatName)
                .input('outletId', sql.Int, targetId)
                .query(`
                    INSERT INTO DishItem (
                        Name, Price, IsOpenPrice, CategoryId, ImageUrl, 
                        OriginalName, OriginalCategory, DisplayCategory, OutletId,
                        IsFavourite
                    )
                    OUTPUT INSERTED.*
                    VALUES (
                        @name, @price, @isOpenPrice, @categoryId, @imageUrl,
                        @originalName, @originalCategory, @displayCategory, @outletId,
                        @isFavourite
                    )
                `);
                
            await pool.request()
                .input('categoryId', sql.Int, targetCatId)
                .query('UPDATE DishGroup SET ItemCount = ItemCount + 1 WHERE Id = @categoryId');
                
            if (finalIsFavourite) {
                await ensureFavouritesGroup(targetId);
                await updateFavouritesCount(targetId, 1);
            }
            
            if (targetId === outletId || !primaryResult) {
                primaryResult = result.recordset[0];
            }
        }
        
        console.log(`✅ Item created across ${targetOutletIds.length} outlets`);
        res.status(201).json(primaryResult);
        
    } catch (err) {
        console.error('❌ Error creating item:', err);
        res.status(500).json({ error: err.message });
    }
};

// ============================================
// UPDATE dish item (UPDATED with isFavourite & multi-outlet support)
// ============================================
const updateItem = async (req, res) => {
    try {
        const { id } = req.params;
        const { 
            name, price, category, 
            originalName, originalCategory, displayCategory, 
            isActive,
            isOpenPrice,
            isFavourite
        } = req.body;
        
        const outletId = req.outletId;
        if (!outletId) {
            return res.status(400).json({ error: 'Outlet ID required' });
        }
        
        const targetOutletIds = await getValidTargetOutletIds(req, outletId);
        const pool = getPool();
        
        // Fetch source item details
        const sourceItemRes = await pool.request()
            .input('id', sql.Int, id)
            .input('outletId', sql.Int, outletId)
            .query('SELECT Name, OriginalName, CategoryId, IsFavourite, ImageUrl FROM DishItem WHERE Id = @id AND OutletId = @outletId');
            
        if (sourceItemRes.recordset.length === 0) {
            return res.status(404).json({ error: 'Item not found' });
        }
        
        const sourceItem = sourceItemRes.recordset[0];
        const searchName = sourceItem.Name;
        const searchOriginalName = sourceItem.OriginalName || searchName;
        
        // Find new category name if provided
        let newCategoryName = null;
        if (category) {
            const catRes = await pool.request()
                .input('categoryId', sql.Int, category)
                .query('SELECT Name FROM DishGroup WHERE Id = @categoryId');
            if (catRes.recordset.length > 0) {
                newCategoryName = catRes.recordset[0].Name;
            }
        }
        
        let imageUrl = req.file ? `/uploads/${req.file.filename}` : (req.body?.imageUrl || req.body?.imageUri || null);
        const finalIsOpenPrice = isOpenPrice === true || isOpenPrice === 'true';
        const finalPrice = finalIsOpenPrice ? 0 : parseFloat(price);
        const newIsFavourite = isFavourite === true || isFavourite === 'true';
        const finalName = name !== undefined ? name.trim() : searchName;
        
        let primaryResult = null;
        
        for (const targetId of targetOutletIds) {
            let targetItemRes;
            if (targetId === parseInt(outletId)) {
                targetItemRes = await pool.request()
                    .input('id', sql.Int, id)
                    .input('targetId', sql.Int, targetId)
                    .query('SELECT Id, CategoryId, IsFavourite FROM DishItem WHERE Id = @id AND OutletId = @targetId');
            } else {
                targetItemRes = await pool.request()
                    .input('searchName', sql.NVarChar, searchName)
                    .input('searchOriginalName', sql.NVarChar, searchOriginalName)
                    .input('finalName', sql.NVarChar, finalName)
                    .input('targetId', sql.Int, targetId)
                    .query(`
                        SELECT Id, CategoryId, IsFavourite FROM DishItem
                        WHERE OutletId = @targetId AND (Name = @searchName OR OriginalName = @searchOriginalName OR Name = @finalName)
                    `);
            }
            
            if (targetItemRes.recordset.length === 0) {
                // Item does not exist in target outlet -> create it!
                const targetCatName = newCategoryName || displayCategory || originalCategory || searchName;
                const targetCatId = await findOrCreateCategoryInOutlet(pool, targetId, targetCatName);
                
                const createdItemRes = await pool.request()
                    .input('name', sql.NVarChar, finalName)
                    .input('price', sql.Decimal(10,2), finalPrice)
                    .input('isOpenPrice', sql.Bit, finalIsOpenPrice ? 1 : 0)
                    .input('isFavourite', sql.Bit, newIsFavourite ? 1 : 0)
                    .input('categoryId', sql.Int, targetCatId)
                    .input('imageUrl', sql.NVarChar, imageUrl || sourceItem.ImageUrl)
                    .input('originalName', sql.NVarChar, originalName || finalName)
                    .input('originalCategory', sql.NVarChar, originalCategory || targetCatName)
                    .input('displayCategory', sql.NVarChar, displayCategory || targetCatName)
                    .input('outletId', sql.Int, targetId)
                    .query(`
                        INSERT INTO DishItem (
                            Name, Price, IsOpenPrice, CategoryId, ImageUrl, 
                            OriginalName, OriginalCategory, DisplayCategory, OutletId,
                            IsFavourite
                        )
                        OUTPUT INSERTED.*
                        VALUES (
                            @name, @price, @isOpenPrice, @categoryId, @imageUrl,
                            @originalName, @originalCategory, @displayCategory, @outletId,
                            @isFavourite
                        )
                    `);
                    
                await pool.request()
                    .input('categoryId', sql.Int, targetCatId)
                    .query('UPDATE DishGroup SET ItemCount = ItemCount + 1 WHERE Id = @categoryId');
                    
                if (newIsFavourite) {
                    await ensureFavouritesGroup(targetId);
                    await updateFavouritesCount(targetId, 1);
                }
                
                if (targetId === parseInt(outletId) || !primaryResult) {
                    primaryResult = createdItemRes.recordset[0];
                }
                continue;
            }
            
            const targetItem = targetItemRes.recordset[0];
            const targetItemId = targetItem.Id;
            const oldCategoryId = targetItem.CategoryId;
            const oldIsFavourite = targetItem.IsFavourite === 1;
            
            let targetNewCatId = oldCategoryId;
            if (newCategoryName) {
                targetNewCatId = await findOrCreateCategoryInOutlet(pool, targetId, newCategoryName);
            }
            
            let updateQuery = 'UPDATE DishItem SET ';
            const updates = [];
            const request = pool.request();
            request.input('id', sql.Int, targetItemId);
            request.input('outletId', sql.Int, targetId);
            
            if (name !== undefined) {
                updates.push('Name = @name');
                request.input('name', sql.NVarChar, name.trim());
            }
            
            updates.push('Price = @price');
            request.input('price', sql.Decimal(10,2), finalPrice);
            
            updates.push('IsOpenPrice = @isOpenPrice');
            request.input('isOpenPrice', sql.Bit, finalIsOpenPrice ? 1 : 0);
            
            updates.push('IsFavourite = @isFavourite');
            request.input('isFavourite', sql.Bit, newIsFavourite ? 1 : 0);
            
            if (newCategoryName) {
                updates.push('CategoryId = @categoryId');
                request.input('categoryId', sql.Int, targetNewCatId);
            }
            
            if (originalName !== undefined) {
                updates.push('OriginalName = @originalName');
                request.input('originalName', sql.NVarChar, originalName);
            }
            
            if (originalCategory !== undefined) {
                updates.push('OriginalCategory = @originalCategory');
                request.input('originalCategory', sql.NVarChar, originalCategory);
            }
            
            if (displayCategory !== undefined) {
                updates.push('DisplayCategory = @displayCategory');
                request.input('displayCategory', sql.NVarChar, displayCategory);
            }
            
            if (isActive !== undefined) {
                updates.push('IsActive = @isActive');
                request.input('isActive', sql.Bit, isActive ? 1 : 0);
            }
            
            if (imageUrl) {
                updates.push('ImageUrl = @imageUrl');
                request.input('imageUrl', sql.NVarChar, imageUrl);
            }
            
            updateQuery += updates.join(', ') + ' OUTPUT INSERTED.* WHERE Id = @id AND OutletId = @outletId';
            const result = await request.query(updateQuery);
            
            if (oldIsFavourite !== newIsFavourite) {
                if (newIsFavourite) {
                    await ensureFavouritesGroup(targetId);
                    await updateFavouritesCount(targetId, 1);
                } else {
                    await updateFavouritesCount(targetId, -1);
                }
            }
            
            if (newCategoryName && oldCategoryId !== targetNewCatId) {
                await pool.request()
                    .input('categoryId', sql.Int, oldCategoryId)
                    .query('UPDATE DishGroup SET ItemCount = ItemCount - 1 WHERE Id = @categoryId');
                await pool.request()
                    .input('categoryId', sql.Int, targetNewCatId)
                    .query('UPDATE DishGroup SET ItemCount = ItemCount + 1 WHERE Id = @categoryId');
            }
            
            if (targetId === parseInt(outletId) || !primaryResult) {
                primaryResult = result.recordset[0];
            }
        }
        
        res.json(primaryResult || { success: true });
    } catch (err) {
        console.error('❌ Error updating item:', err);
        res.status(500).json({ error: err.message });
    }
};

// ============================================
// DELETE dish item (UPDATED with multi-outlet support)
// ============================================
const deleteItem = async (req, res) => {
    try {
        const { id } = req.params;
        const outletId = req.outletId;
        
        if (!outletId) {
            return res.status(400).json({ error: 'Outlet ID required' });
        }
        
        const targetOutletIds = await getValidTargetOutletIds(req, outletId);
        const pool = getPool();
        
        const sourceItemRes = await pool.request()
            .input('id', sql.Int, id)
            .input('outletId', sql.Int, outletId)
            .query('SELECT Name, OriginalName FROM DishItem WHERE Id = @id AND OutletId = @outletId');
            
        if (sourceItemRes.recordset.length === 0) {
            return res.status(404).json({ error: 'Item not found' });
        }
        
        const searchName = sourceItemRes.recordset[0].Name;
        const searchOriginalName = sourceItemRes.recordset[0].OriginalName || searchName;
        
        for (const targetId of targetOutletIds) {
            let targetItemRes;
            if (targetId === parseInt(outletId)) {
                targetItemRes = await pool.request()
                    .input('id', sql.Int, id)
                    .input('targetId', sql.Int, targetId)
                    .query('SELECT Id, CategoryId, IsFavourite FROM DishItem WHERE Id = @id AND OutletId = @targetId');
            } else {
                targetItemRes = await pool.request()
                    .input('searchName', sql.NVarChar, searchName)
                    .input('searchOriginalName', sql.NVarChar, searchOriginalName)
                    .input('targetId', sql.Int, targetId)
                    .query(`
                        SELECT Id, CategoryId, IsFavourite FROM DishItem 
                        WHERE OutletId = @targetId AND (Name = @searchName OR OriginalName = @searchOriginalName)
                    `);
            }
                
            if (targetItemRes.recordset.length === 0) continue;
            
            const targetItemId = targetItemRes.recordset[0].Id;
            const categoryId = targetItemRes.recordset[0].CategoryId;
            const wasFavourite = targetItemRes.recordset[0].IsFavourite === 1;
            
            await pool.request()
                .input('id', sql.Int, targetItemId)
                .query('DELETE FROM DishItem WHERE Id = @id');
                
            await pool.request()
                .input('categoryId', sql.Int, categoryId)
                .query('UPDATE DishGroup SET ItemCount = ItemCount - 1 WHERE Id = @categoryId');
                
            if (wasFavourite) {
                await updateFavouritesCount(targetId, -1);
            }
        }
        
        res.json({ message: 'Item deleted successfully' });
    } catch (err) {
        console.error('Error deleting item:', err);
        res.status(500).json({ error: err.message });
    }
};

module.exports = {
    getAllItems,
    getItemsByCategory,
    createItem,
    updateItem,
    deleteItem
};