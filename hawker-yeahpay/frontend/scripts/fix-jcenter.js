// frontend/scripts/fix-jcenter.js
// EAS Cloud Build Hook & Native Java Monkey-Patcher

const fs = require('fs');
const path = require('path');

console.log('🚀 Running fix-jcenter.js postinstall hook...');

// 1. Remove jcenter() references from node_modules build.gradle files
function removeJCenter(dir) {
  if (!fs.existsSync(dir)) return;
  const files = fs.readdirSync(dir);
  for (const file of files) {
    const fullPath = path.join(dir, file);
    if (fs.statSync(fullPath).isDirectory()) {
      if (file !== '.bin' && file !== '.cache') {
        removeJCenter(fullPath);
      }
    } else if (file === 'build.gradle') {
      try {
        let content = fs.readFileSync(fullPath, 'utf8');
        if (content.includes('jcenter()')) {
          content = content.replace(/jcenter\(\)/g, '// jcenter()');
          fs.writeFileSync(fullPath, content, 'utf8');
          console.log(`✅ Removed jcenter() from ${fullPath}`);
        }
      } catch (e) {
        // Ignore read/write errors
      }
    }
  }
}

const nodeModulesPath = path.join(__dirname, '..', 'node_modules');
removeJCenter(nodeModulesPath);

// 2. Patch ThermalPrinterModule.java directly if present in node_modules
const thermalModuleJavaPath = path.join(
  nodeModulesPath,
  'react-native-thermal-printer',
  'android',
  'src',
  'main',
  'java',
  'com',
  'reactnativethermalprinter',
  'ThermalPrinterModule.java'
);

if (fs.existsSync(thermalModuleJavaPath)) {
  try {
    let javaContent = fs.readFileSync(thermalModuleJavaPath, 'utf8');

    // Add Canvas, Paint, Typeface, Color imports if missing
    if (!javaContent.includes('import android.graphics.Canvas;')) {
      javaContent = javaContent.replace(
        'import android.graphics.Bitmap;',
        'import android.graphics.Bitmap;\nimport android.graphics.Canvas;\nimport android.graphics.Paint;\nimport android.graphics.Typeface;\nimport android.graphics.Color;'
      );
    }

    // Patch getBluetoothConnectionWithMacAddress to perform direct bonded devices lookup
    if (!javaContent.includes('BluetoothAdapter.getDefaultAdapter().getBondedDevices()') || javaContent.includes('device.getDevice().getAddress().contentEquals(macAddress)')) {
      const oldMethod = `private BluetoothConnection getBluetoothConnectionWithMacAddress(String macAddress) {
    for (BluetoothConnection device : btDevicesList) {
      if (device.getDevice().getAddress().contentEquals(macAddress))
        return device;
    }
    return null;
  }`;

      const newMethod = `private BluetoothConnection getBluetoothConnectionWithMacAddress(String macAddress) {
    if (btDevicesList != null && btDevicesList.size() > 0) {
      for (BluetoothConnection device : btDevicesList) {
        if (device != null && device.getDevice() != null && device.getDevice().getAddress() != null) {
          if (device.getDevice().getAddress().equalsIgnoreCase(macAddress))
            return device;
        }
      }
    }
    try {
      BluetoothAdapter bluetoothAdapter = BluetoothAdapter.getDefaultAdapter();
      if (bluetoothAdapter != null) {
        Set<BluetoothDevice> pairedDevices = bluetoothAdapter.getBondedDevices();
        if (pairedDevices != null) {
          for (BluetoothDevice device : pairedDevices) {
            if (device != null) {
              String dAddress = device.getAddress();
              String dName = device.getName();
              if ((dAddress != null && dAddress.equalsIgnoreCase(macAddress)) ||
                  (dName != null && dName.equalsIgnoreCase(macAddress)) ||
                  (dAddress != null && macAddress != null && dAddress.replace(":", "").equalsIgnoreCase(macAddress.replace(":", "")))) {
                return new BluetoothConnection(device);
              }
            }
          }
        }
      }
    } catch (Exception e) {
      e.printStackTrace();
    }
    return null;
  }`;

      if (javaContent.includes(oldMethod)) {
        javaContent = javaContent.replace(oldMethod, newMethod);
      }

      // Add null check return on btPrinter
      if (javaContent.includes('this.jsPromise.reject("Connection Error", "Bluetooth Device Not Found");')) {
        javaContent = javaContent.replace(
          'this.jsPromise.reject("Connection Error", "Bluetooth Device Not Found");',
          'this.jsPromise.reject("Connection Error", "Bluetooth Device Not Found. Please ensure printer is paired in phone Bluetooth settings.");\n      return;'
        );
      }
    }

    // 1. Remove existing implementations of helper methods to prevent duplicates or symbol mismatches
    javaContent = javaContent.replace(/private Bitmap getBitmapFromUrl\([^)]*\)\s*\{[\s\S]*?\n  \}/g, '');
    javaContent = javaContent.replace(/private Bitmap createHeaderBitmap\([^)]*\)\s*\{[\s\S]*?\n  \}/g, '');
    javaContent = javaContent.replace(/private String preprocessImgTag\([^)]*\)\s*\{[\s\S]*?\n  \}/g, '');

    // 2. Define the new implementations
    const newHelperMethods = `
  private Bitmap getBitmapFromUrl(EscPosPrinter printer, String url) {
    try {
      int width = printer != null ? printer.getPrinterWidthPx() : 384;
      int logoMax = (int) (width * 0.60);

      Bitmap orig = Glide
        .with(getCurrentActivity())
        .asBitmap()
        .load(url)
        .override(logoMax, logoMax)
        .fitCenter()
        .submit()
        .get();

      if (orig == null) return null;

      Bitmap centered = Bitmap.createBitmap(width, orig.getHeight(), Bitmap.Config.ARGB_8888);
      Canvas canvas = new Canvas(centered);
      canvas.drawColor(Color.WHITE);
      float left = Math.max(0, ((width - orig.getWidth()) / 2f) - (width * 0.04f));
      canvas.drawBitmap(orig, left, 0, null);

      return centered;
    } catch (Exception e) {
      e.printStackTrace();
      return null;
    }
  }

  private Bitmap createHeaderBitmap(EscPosPrinter printer, String leftUrl, String centerText, String rightUrl) {
    try {
      int width = printer != null ? printer.getPrinterWidthPx() : 384;
      int margin = (int) (width * 0.04);
      int logoSize = (int) (width * 0.18);
      int height = Math.max(logoSize, 80);

      Bitmap combined = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888);
      Canvas canvas = new Canvas(combined);
      canvas.drawColor(Color.WHITE);

      if (!TextUtils.isEmpty(leftUrl)) {
        try {
          Bitmap leftBmp = Glide.with(getCurrentActivity())
            .asBitmap()
            .load(leftUrl)
            .override(logoSize, logoSize)
            .fitCenter()
            .submit()
            .get();
          if (leftBmp != null) {
            int top = (height - leftBmp.getHeight()) / 2;
            canvas.drawBitmap(leftBmp, margin, top, null);
          }
        } catch (Exception e) {
          e.printStackTrace();
        }
      }

      if (!TextUtils.isEmpty(rightUrl)) {
        try {
          Bitmap rightBmp = Glide.with(getCurrentActivity())
            .asBitmap()
            .load(rightUrl)
            .override(logoSize, logoSize)
            .fitCenter()
            .submit()
            .get();
          if (rightBmp != null) {
            int leftPos = width - rightBmp.getWidth() - margin;
            int top = (height - rightBmp.getHeight()) / 2;
            canvas.drawBitmap(rightBmp, leftPos, top, null);
          }
        } catch (Exception e) {
          e.printStackTrace();
        }
      }

      if (!TextUtils.isEmpty(centerText)) {
        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        paint.setColor(Color.BLACK);
        paint.setTextSize((float) (width * 0.075));
        paint.setTypeface(Typeface.create(Typeface.DEFAULT, Typeface.BOLD));
        paint.setTextAlign(Paint.Align.CENTER);

        float x = width / 2f;
        float y = (height / 2f) - ((paint.descent() + paint.ascent()) / 2f);
        canvas.drawText(centerText, x, y, paint);
      }

      return combined;
    } catch (Exception e) {
      e.printStackTrace();
      return null;
    }
  }

  private String preprocessImgTag(EscPosPrinter printer, String text) {
    Pattern p = Pattern.compile("(?:\\\\[[CLR]\\\\])?\\\\s*<img\\\\s*>\\\\s*(https?://[^<]+)\\\\s*<\\\\/img\\\\s*>");
    Matcher m = p.matcher(text);
    StringBuffer sb = new StringBuffer();
    while (m.find()) {
      String firstGroup = m.group(1);
      Bitmap urlBmp = getBitmapFromUrl(printer, firstGroup);
      if (urlBmp != null) {
        m.appendReplacement(sb, Matcher.quoteReplacement("<img>" + PrinterTextParserImg.bitmapToHexadecimalString(printer, urlBmp) + "</img>"));
      } else {
        m.appendReplacement(sb, "");
      }
    }
    m.appendTail(sb);
    String processed = sb.toString();

    Pattern headerPattern = Pattern.compile("<headerlogo\\\\s+left=\\\"([^\\\"]*)\\\"\\\\s+center=\\\"([^\\\"]*)\\\"\\\\s+right=\\\"([^\\\"]*)\\\"\\\\s*/>");
    Matcher headerMatcher = headerPattern.matcher(processed);
    StringBuffer sbHeader = new StringBuffer();
    while (headerMatcher.find()) {
      String leftUrl = headerMatcher.group(1);
      String centerText = headerMatcher.group(2);
      String rightUrl = headerMatcher.group(3);
      Bitmap headerBmp = createHeaderBitmap(printer, leftUrl, centerText, rightUrl);
      if (headerBmp != null) {
        headerMatcher.appendReplacement(sbHeader, Matcher.quoteReplacement("<img>" + PrinterTextParserImg.bitmapToHexadecimalString(printer, headerBmp) + "</img>"));
      } else {
        headerMatcher.appendReplacement(sbHeader, "");
      }
    }
    headerMatcher.appendTail(sbHeader);

    return sbHeader.toString();
  }
`;

    // Inject helper methods before printIt
    javaContent = javaContent.replace(
      'private void printIt(DeviceConnection printerConnection, String payload, boolean autoCut, boolean openCashbox, double mmFeedPaper, double printerDpi, double printerWidthMM, double printerNbrCharactersPerLine) {',
      newHelperMethods + '\n  private void printIt(DeviceConnection printerConnection, String payload, boolean autoCut, boolean openCashbox, double mmFeedPaper, double printerDpi, double printerWidthMM, double printerNbrCharactersPerLine) {'
    );

    // Ensure printIt passes printer to preprocessImgTag
    javaContent = javaContent.replace(
      /preprocessImgTag\((?:printer,\s*)?payload\)/g,
      'preprocessImgTag(printer, payload)'
    );

    fs.writeFileSync(thermalModuleJavaPath, javaContent, 'utf8');
    console.log('✅ ThermalPrinterModule.java successfully patched by fix-jcenter.js');
  } catch (err) {
    console.log('⚠️ Error patching ThermalPrinterModule.java:', err.message);
  }
}

console.log('🎉 fix-jcenter.js execution complete.');

