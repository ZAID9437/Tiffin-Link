import 'package:flutter/material.dart';

class AppColors {
  // Primary brand palette from design screenshot
  static const Color darkEspresso = Color(0xFF20140E);
  static const Color primaryDark = Color(0xFF1E130D);
  static const Color primaryText = Color(0xFF1E130D);
  static const Color secondaryText = Color(0xFF756C66);
  static const Color lightText = Color(0xFF9E958F);

  // Backgrounds & Surfaces
  static const Color bgCream = Color(0xFFFBF8F4);
  static const Color bgWarmPeach = Color(0xFFFDEEE4);
  static const Color bgPeachLight = Color(0xFFFFF7F2);
  static const Color cardSurface = Colors.white;

  // Indicators & Borders
  static const Color indicatorActive = Color(0xFF20140E);
  static const Color indicatorInactive = Color(0xFFE5DDD5);
  static const Color subtleBorder = Color(0xFFEDE5DC);

  // Accent & Status
  static const Color accentOrange = Color(0xFFFF7A30);
  static const Color accentAmber = Color(0xFFFFB039);
  static const Color statusGreen = Color(0xFF2EAA5B);
  static const Color statusGreenBg = Color(0xFFE9F8EE);

  // Shadows
  static Color shadowColor = const Color(0xFF20140E).withValues(alpha: 0.08);
  static Color cardShadow = const Color(0xFF20140E).withValues(alpha: 0.06);
}
