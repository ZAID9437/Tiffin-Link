import 'package:device_preview/device_preview.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'core/theme/app_theme.dart';
import 'screens/splash/splash_screen.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();

  // Edge-to-edge transparent navigation bar with dark status bar icons
  SystemChrome.setSystemUIOverlayStyle(
    const SystemUiOverlayStyle(
      statusBarColor: Colors.transparent,
      statusBarIconBrightness: Brightness.dark,
      systemNavigationBarColor: Colors.transparent,
      systemNavigationBarIconBrightness: Brightness.dark,
    ),
  );

  // Fix iPhone 12 definition bug and add rich Android devices
  final List<DeviceInfo> customDevices = [
    // --- iOS Devices ---
    ...Devices.ios.all.map((device) {
      if (device.identifier.name == 'iphone-12') {
        return Devices.ios.iPhone13.copyWith(
          name: 'iPhone 12',
          identifier: device.identifier,
        );
      }
      return device;
    }),

    // --- Popular Android Devices ---
    ...Devices.android.all,

    // Additional popular Android models
    Devices.android.googlePixel9ProXL.copyWith(
      name: 'Samsung Galaxy S24 Ultra',
      identifier: const DeviceIdentifier(
        TargetPlatform.android,
        DeviceType.phone,
        'samsung-s24-ultra',
      ),
      screenSize: const Size(412, 915),
    ),
    Devices.android.samsungGalaxyS20.copyWith(
      name: 'Samsung Galaxy S24',
      identifier: const DeviceIdentifier(
        TargetPlatform.android,
        DeviceType.phone,
        'samsung-s24',
      ),
      screenSize: const Size(360, 780),
    ),
    Devices.android.googlePixel9.copyWith(
      name: 'Google Pixel 8 Pro',
      identifier: const DeviceIdentifier(
        TargetPlatform.android,
        DeviceType.phone,
        'google-pixel-8-pro',
      ),
      screenSize: const Size(412, 892),
    ),
    Devices.android.onePlus8Pro.copyWith(
      name: 'OnePlus 12',
      identifier: const DeviceIdentifier(
        TargetPlatform.android,
        DeviceType.phone,
        'oneplus-12',
      ),
      screenSize: const Size(412, 915),
    ),
    Devices.android.googlePixel9.copyWith(
      name: 'Nothing Phone (2)',
      identifier: const DeviceIdentifier(
        TargetPlatform.android,
        DeviceType.phone,
        'nothing-phone-2',
      ),
      screenSize: const Size(412, 915),
    ),
    Devices.android.samsungGalaxyNote20.copyWith(
      name: 'Xiaomi 14 Pro',
      identifier: const DeviceIdentifier(
        TargetPlatform.android,
        DeviceType.phone,
        'xiaomi-14-pro',
      ),
      screenSize: const Size(412, 915),
    ),

    // --- Other platforms ---
    ...Devices.macOS.all,
    ...Devices.windows.all,
  ];

  runApp(
    DevicePreview(
      enabled: !kReleaseMode,
      devices: customDevices,
      defaultDevice: Devices.ios.iPhone16ProMax,
      builder: (context) => const TiffinLinkApp(),
    ),
  );
}

class TiffinLinkApp extends StatelessWidget {
  const TiffinLinkApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'TiffinLink',
      debugShowCheckedModeBanner: false,
      locale: DevicePreview.locale(context),
      builder: DevicePreview.appBuilder,
      theme: AppTheme.lightTheme,
      home: const SplashScreen(),
    );
  }
}
