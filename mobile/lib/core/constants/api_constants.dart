import 'dart:io' show Platform;
import 'package:flutter/foundation.dart';

class ApiConstants {
  // Configurable base URL for TiffinLink backend
  // Automatically detects Android emulator (10.0.2.2) vs iOS/Desktop/Web (localhost)
  static String get baseUrl {
    if (kIsWeb) {
      return 'http://localhost:5000/api';
    }
    try {
      if (Platform.isAndroid) {
        // Standard Android emulator loopback alias
        return 'http://10.0.2.2:5000/api';
      }
    } catch (_) {
      // In web or non-io environment fallback
    }
    return 'http://localhost:5000/api';
  }

  // Endpoints matching server/src/routes
  static String get authLogin => '$baseUrl/auth/login';
  static String get authSendOtp => '$baseUrl/auth/send-otp';
  static String get authVerifyOtp => '$baseUrl/auth/verify-otp';
  static String get authRegister => '$baseUrl/auth/register';
  static String get authMe => '$baseUrl/auth/me';

  static String get providers => '$baseUrl/providers';
  static String get orders => '$baseUrl/orders';
  static String get subscriptions => '$baseUrl/subscriptions';
  static String get serviceAreas => '$baseUrl/service-areas';
  static String get customerProfile => '$baseUrl/customer/profile';
}

