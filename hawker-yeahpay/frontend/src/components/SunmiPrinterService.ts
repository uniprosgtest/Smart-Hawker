import { Platform } from 'react-native';

// Helper to safely load and call sunmi-printer-expo functions
let sunmiPrinterModule: any = null;
const getSunmiPrinterModule = () => {
  if (Platform.OS !== 'android') return null;
  if (!sunmiPrinterModule) {
    try {
      sunmiPrinterModule = require('sunmi-printer-expo');
    } catch (error) {
      console.log('sunmi-printer-expo native module is not available (running in Expo Go)');
    }
  }
  return sunmiPrinterModule;
};

const initPrinter = async () => {
  const mod = getSunmiPrinterModule();
  if (mod && mod.initPrinter) return await mod.initPrinter();
  throw new Error('Sunmi printer module not loaded');
};

const printText = async (text: string) => {
  const mod = getSunmiPrinterModule();
  if (mod && mod.printText) return await mod.printText(text);
};

const printTextWithSize = async (text: string, size: number) => {
  const mod = getSunmiPrinterModule();
  if (mod && mod.printTextWithSize) return await mod.printTextWithSize(text, size);
};

const printImageBase64 = async (base64: string) => {
  const mod = getSunmiPrinterModule();
  if (mod && mod.printImageBase64) return await mod.printImageBase64(base64);
};

const printQRCode = async (data: string, size: number, errorCorrection: number) => {
  const mod = getSunmiPrinterModule();
  if (mod && mod.printQRCode) return await mod.printQRCode(data, size, errorCorrection);
};

const lineWrap = async (lines: number) => {
  const mod = getSunmiPrinterModule();
  if (mod && mod.lineWrap) return await mod.lineWrap(lines);
};

const cutPaper = async () => {
  const mod = getSunmiPrinterModule();
  if (mod && mod.cutPaper) return await mod.cutPaper();
};


class SunmiPrinterService {

  static async init(): Promise<boolean> {
    if (Platform.OS !== 'android') {
      console.log('Not Android - cannot use Sunmi printer');
      return false;
    }

    try {
      await initPrinter();
      console.log('✅ Sunmi printer initialized');
      return true;
    } catch (error) {
      console.log('❌ Printer init failed:', error);
      return false;
    }
  }

  // Convert any image URL to Base64
  private static async urlToBase64(url: string): Promise<string> {
    console.log('🔄 Converting URL to Base64:', url);
    const response = await fetch(url);
    const blob = await response.blob();

    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        let base64 = reader.result as string;
        if (base64.includes(',')) {
          base64 = base64.split(',')[1];
        }
        resolve(base64);
      };
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  }

  // Print logos
  private static async printLogos(companySettings: any): Promise<void> {
    const hasCompanyLogo = companySettings.showCompanyLogo && companySettings.companyLogo;
    const hasHalalLogo = companySettings.showHalalLogo && companySettings.halalLogo;

    if (hasCompanyLogo) {
      try {
        let logoUrl = companySettings.companyLogo;
        if (logoUrl && !logoUrl.startsWith('http')) {
          logoUrl = `https://hawker-yeahpay-production.up.railway.app${logoUrl}`;
        }
        const base64Image = await this.urlToBase64(logoUrl);
        await printImageBase64(base64Image);
        await lineWrap(1);
        console.log('✅ Company logo printed');
      } catch (e) {
        console.log('❌ Company logo failed:', e);
      }
    }

    if (hasHalalLogo) {
      try {
        let halalUrl = companySettings.halalLogo;
        if (halalUrl && !halalUrl.startsWith('http')) {
          halalUrl = `https://hawker-yeahpay-production.up.railway.app${halalUrl}`;
        }
        const base64Image = await this.urlToBase64(halalUrl);
        await printImageBase64(base64Image);
        await lineWrap(1);
        console.log('✅ Halal logo printed');
      } catch (e) {
        console.log('❌ Halal logo failed:', e);
      }
    }
  }

  // Center text (full width 32 chars)
  private static async center(text: string): Promise<void> {
    const maxWidth = 32;
    let displayText = text;
    if (displayText.length > maxWidth) {
      displayText = displayText.substring(0, maxWidth - 3) + '...';
    }
    const padding = Math.max(0, Math.floor((maxWidth - displayText.length) / 2));
    const centeredText = ' '.repeat(padding) + displayText;
    await printText(centeredText);
  }

  // Big Center text for Store Name (matches Bluetooth printer big title font)
  private static async centerBig(text: string, size: number = 32): Promise<void> {
    try {
      const mod = getSunmiPrinterModule();
      if (mod && mod.printTextWithSize) {
        await mod.printTextWithSize(text + '\n', size);
        return;
      }
    } catch (e) {
      console.log('centerBig fallback:', e);
    }
    await this.center(text);
  }

  // Big Two Columns for Grand Total (matches Bluetooth printer tall/big grand total font)
  private static async twoColsBig(left: string, right: string, size: number = 28): Promise<void> {
    try {
      const mod = getSunmiPrinterModule();
      if (mod && mod.printTextWithSize) {
        const leftWidth = 10;
        let line = left.substring(0, leftWidth).padEnd(leftWidth, ' ');
        line += right.substring(0, 10).padStart(10, ' ');
        await mod.printTextWithSize(line + '\n', size);
        return;
      }
    } catch (e) {
      console.log('twoColsBig fallback:', e);
    }
    await this.twoCols(left, right);
  }

  // Left aligned
  private static async left(text: string): Promise<void> {
    await printText(text);
  }

  // Divider line (full width 32 chars)
  private static async divider(char: string = '-'): Promise<void> {
    await printText(char.repeat(32));
  }

  // Double divider
  private static async doubleDivider(char: string = '='): Promise<void> {
    await printText(char.repeat(32));
  }

  // Two columns (for totals)
  private static async twoCols(left: string, right: string): Promise<void> {
    const leftWidth = 20;
    let line = left.substring(0, leftWidth).padEnd(leftWidth, ' ');
    line += right.substring(0, 12).padStart(12, ' ');
    await printText(line);
  }

  // Four columns for items (ITEM, QTY, PRICE, TOTAL)
  private static async itemRow(name: string, qty: string, price: string, total: string): Promise<void> {
    const nameWidth = 14;
    const qtyWidth = 4;
    const priceWidth = 6;
    const totalWidth = 8;

    let line = name.substring(0, nameWidth).padEnd(nameWidth, ' ');
    line += qty.substring(0, qtyWidth).padStart(qtyWidth, ' ');
    line += price.substring(0, priceWidth).padStart(priceWidth, ' ');
    line += total.substring(0, totalWidth).padStart(totalWidth, ' ');
    await printText(line);
  }

  // Item header
  private static async itemHeader(): Promise<void> {
    let line = 'ITEM'.padEnd(14, ' ');
    line += 'QTY'.padStart(4, ' ');
    line += 'PRICE'.padStart(6, ' ');
    line += 'TOTAL'.padStart(8, ' ');
    await printText(line);
  }
  // Add this method to SunmiPrinterService class
  // Add this method to SunmiPrinterService class
  static async printRawText(text: string): Promise<boolean> {
    try {
      await this.init();
      const lines = text.split('\n');
      for (const line of lines) {
        if (line.trim() || line === '') {
          await printText(line);
        }
      }
      return true;
    } catch (error) {
      console.log('Raw text print error:', error);
      return false;
    }
  }

  static async cutPaper(): Promise<boolean> {
    try {
      await this.init();
      await lineWrap(1);
      await cutPaper();
      return true;
    } catch (error) {
      console.log('Cut paper error:', error);
      return false;
    }
  }
  // ✅✅✅ FIXED: printReceipt with Date Format + QTY Alignment ✅✅✅
  static async printReceipt(saleData: any, companySettings: any): Promise<boolean> {
    try {
      await this.init();

      const symbol = companySettings.currencySymbol || '$';

      // ============ HEADER SECTION ============
      await this.doubleDivider('=');
      if (saleData.isReprint) {
        await this.center('*** REPRINT ***');
      }
      await lineWrap(1);

      await this.printLogos(companySettings);

      await this.centerBig(companySettings.name || 'YOUR STORE', 32);
      await lineWrap(1);

      if (companySettings.address) {
        const addressLines = companySettings.address.split('\n');
        for (const line of addressLines) {
          if (line.trim()) {
            await this.center(line.trim());
          }
        }
      }

      if (companySettings.phone) {
        await this.center(`📞 ${companySettings.phone}`);
      }

      if (companySettings.email) {
        await this.center(`📧 ${companySettings.email}`);
      }

      if (companySettings.gstNo) {
        await this.center(`GST Reg No: ${companySettings.gstNo}`);
      }

      await this.doubleDivider('=');
      await lineWrap(1);

      // ============ BILL DETAILS ============
      // ✅✅✅ FIXED: Date Format - DD/MM/YYYY ✅✅✅
      let dateStr = '';
      const rawDate = saleData.originalDate || saleData.date || saleData.SaleDate;
      if (rawDate) {
        const dateStrRaw = String(rawDate).trim();
        const matchISO = dateStrRaw.match(/^(\d{4})[-/](\d{2})[-/](\d{2})[T ](\d{2}):(\d{2})/);
        const matchSG = dateStrRaw.match(/^(\d{2})[-/](\d{2})[-/](\d{4})[T ](\d{2}):(\d{2})/);
        if (matchISO) {
          const [_, yearStr, monthStr, dayStr, hourStr, minuteStr] = matchISO;
          dateStr = `${dayStr}/${monthStr}/${yearStr} ${hourStr}:${minuteStr}`;
        } else if (matchSG) {
          const [_, dayStr, monthStr, yearStr, hourStr, minuteStr] = matchSG;
          dateStr = `${dayStr}/${monthStr}/${yearStr} ${hourStr}:${minuteStr}`;
        } else {
          try {
            let parsedDate = new Date(dateStrRaw);
            if (isNaN(parsedDate.getTime())) {
              parsedDate = new Date();
            }
            const day = String(parsedDate.getDate()).padStart(2, '0');
            const month = String(parsedDate.getMonth() + 1).padStart(2, '0');
            const year = parsedDate.getFullYear();
            const hours = String(parsedDate.getHours()).padStart(2, '0');
            const minutes = String(parsedDate.getMinutes()).padStart(2, '0');
            dateStr = `${day}/${month}/${year} ${hours}:${minutes}`;
          } catch (e) {
            const now = new Date();
            const day = String(now.getDate()).padStart(2, '0');
            const month = String(now.getMonth() + 1).padStart(2, '0');
            const year = now.getFullYear();
            const hours = String(now.getHours()).padStart(2, '0');
            const minutes = String(now.getMinutes()).padStart(2, '0');
            dateStr = `${day}/${month}/${year} ${hours}:${minutes}`;
          }
        }
      } else {
        const now = new Date();
        const day = String(now.getDate()).padStart(2, '0');
        const month = String(now.getMonth() + 1).padStart(2, '0');
        const year = now.getFullYear();
        const hours = String(now.getHours()).padStart(2, '0');
        const minutes = String(now.getMinutes()).padStart(2, '0');
        dateStr = `${day}/${month}/${year} ${hours}:${minutes}`;
      }

      const formattedCurrency = (val: number) => `${symbol} ${val.toFixed(2)}`;

      await this.left(`INVOICE NO : ${saleData.invoiceNumber || saleData.id}`);
      await this.left(`DATE       : ${dateStr}`);  // ✅ DD/MM/YYYY
      await this.left(`CASHIER    : ${saleData.cashier || companySettings.cashierName || 'Staff'}`);
      await this.divider('-');

      // ============ ITEMS SECTION ============
      await this.itemHeader();  // ✅ FIXED HEADER
      await this.divider('-');

      for (const item of saleData.items || []) {
        const itemName = (item.name || '').substring(0, 14);
        const qty = (item.quantity || 1).toString();
        const price = item.price.toFixed(2);
        const total = (item.price * item.quantity).toFixed(2);

        await this.itemRow(itemName, qty, price, total);  // ✅ FIXED ALIGNMENT

        if (item.quantity > 10) {
          await this.left(`    @ ${price} ea`);
        }
      }

      await this.divider('-');

      // ============ SUBTOTAL, DISCOUNT & GST ============
      let subtotal = saleData.total;
      let grandTotal = subtotal;

      const hasDiscount = saleData.discountAmount && saleData.discountAmount > 0;
      if (hasDiscount) {
        const originalTotal = saleData.total + saleData.discountAmount;
        await this.twoCols('Sub Total:', formattedCurrency(originalTotal));
        await this.twoCols('Discount:', `-${formattedCurrency(saleData.discountAmount)}`);
        if (saleData.discountType === 'percentage') {
          await this.left(`    (${saleData.discountValue}% off)`);
        }
        await this.divider('-');
        subtotal = saleData.total;
      }

      if (companySettings.gstPercentage > 0) {
        const isExclusive = companySettings.gstType === 'exclusive';
        const gstAmount = isExclusive
          ? subtotal * (companySettings.gstPercentage / 100)
          : subtotal * (companySettings.gstPercentage / (100 + companySettings.gstPercentage));
        const beforeGst = isExclusive ? subtotal : subtotal - gstAmount;
        grandTotal = isExclusive ? subtotal + gstAmount : subtotal;

        await this.twoCols(isExclusive ? 'Sub Total:' : 'Sub Total (before GST):', formattedCurrency(beforeGst));
        await this.twoCols(`GST (${companySettings.gstPercentage}%):`, formattedCurrency(gstAmount));
        await this.divider('-');
      } else if (!hasDiscount) {
        await this.twoCols('Sub Total:', formattedCurrency(subtotal));
        await this.divider('-');
      }

      // ============ GRAND TOTAL ============
      await this.twoColsBig('GRAND TOTAL:', formattedCurrency(grandTotal), 28);
      await this.doubleDivider('=');

      // ============ PAYMENT ============
      await this.twoCols('PAYMENT:', saleData.paymentMethod || 'Cash');

      if (saleData.cashPaid && saleData.cashPaid > 0) {
        await this.twoCols('PAID:', formattedCurrency(saleData.cashPaid));
        if (saleData.change && saleData.change > 0) {
          await this.twoCols('CHANGE:', formattedCurrency(saleData.change));
        }
      }

      await lineWrap(1);

      // ============ FOOTER ============
      await this.center('THANK YOU! COME AGAIN!');
      await lineWrap(1);
      await this.center('SMARTHAWKER BY UNIPROSG');

      if (companySettings.gstPercentage > 0) {
        if (companySettings.gstType === 'exclusive') {
          await this.center(`* GST of ${companySettings.gstPercentage}% added`);
        } else {
          await this.center(`* Prices include ${companySettings.gstPercentage}% GST`);
        }
      }

      await lineWrap(1);
      await cutPaper();

      return true;

    } catch (error) {
      console.log('❌ Print error:', error);
      return false;
    }
  }
}

export default SunmiPrinterService;