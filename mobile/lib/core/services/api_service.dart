import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import '../constants/api_constants.dart';
import 'storage_service.dart';

class ApiResponse<T> {
  final bool success;
  final String message;
  final T? data;
  final String? token;

  const ApiResponse({
    required this.success,
    required this.message,
    this.data,
    this.token,
  });
}

class ApiService {
  static final ApiService _instance = ApiService._internal();
  factory ApiService() => _instance;
  ApiService._internal();

  String? _authToken;

  void setAuthToken(String? token) {
    _authToken = token;
  }

  Future<void> init() async {
    _authToken = await StorageService.getToken();
  }

  Map<String, String> get _headers => {
        'Content-Type': 'application/json',
        if (_authToken != null) 'Authorization': 'Bearer $_authToken',
      };

  /// Verify backend connectivity
  Future<bool> checkBackendHealth() async {
    try {
      final response = await http
          .get(Uri.parse('${ApiConstants.baseUrl}/health'))
          .timeout(const Duration(seconds: 4));
      return response.statusCode == 200;
    } catch (e) {
      debugPrint('Backend connection check note: $e');
      return false;
    }
  }

  /// Real-time Send OTP to user email
  Future<ApiResponse<void>> sendOtp({
    required String email,
    String role = 'customer',
  }) async {
    try {
      final response = await http.post(
        Uri.parse(ApiConstants.authSendOtp),
        headers: {'Content-Type': 'application/json'},
        body: json.encode({
          'email': email.trim().toLowerCase(),
          'role': role,
        }),
      );

      final Map<String, dynamic> body = json.decode(response.body);
      final bool success = body['success'] == true;
      final String message = body['message'] ??
          (success
              ? 'Verification code sent successfully'
              : 'Failed to send verification code');

      return ApiResponse(
        success: success,
        message: message,
      );
    } catch (e) {
      return ApiResponse(
        success: false,
        message: 'Could not connect to server. Check your network.',
      );
    }
  }

  /// Real-time Verify OTP & authenticate
  Future<ApiResponse<Map<String, dynamic>>> verifyOtp({
    required String email,
    required String otp,
    String role = 'customer',
  }) async {
    try {
      final response = await http.post(
        Uri.parse(ApiConstants.authVerifyOtp),
        headers: {'Content-Type': 'application/json'},
        body: json.encode({
          'email': email.trim().toLowerCase(),
          'otp': otp.trim(),
          'role': role,
        }),
      );

      final Map<String, dynamic> body = json.decode(response.body);
      final bool success = body['success'] == true;
      final String message = body['message'] ??
          (success ? 'Verified successfully' : 'Verification failed');

      if (success) {
        final token = body['accessToken'] as String?;
        final user = body['user'] as Map<String, dynamic>?;

        if (token != null && user != null) {
          _authToken = token;
          await StorageService.saveSession(token: token, user: user);
        }

        return ApiResponse(
          success: true,
          message: message,
          token: token,
          data: user,
        );
      } else {
        return ApiResponse(
          success: false,
          message: message,
        );
      }
    } catch (e) {
      return ApiResponse(
        success: false,
        message: 'Network error verifying code: $e',
      );
    }
  }

  /// Real-time Password Login
  Future<ApiResponse<Map<String, dynamic>>> loginWithPassword({
    required String email,
    required String password,
    String role = 'customer',
  }) async {
    try {
      final response = await http.post(
        Uri.parse(ApiConstants.authLogin),
        headers: {'Content-Type': 'application/json'},
        body: json.encode({
          'email': email.trim().toLowerCase(),
          'password': password,
          'role': role,
        }),
      );

      final Map<String, dynamic> body = json.decode(response.body);
      final bool success = body['success'] == true;
      final String message = body['message'] ??
          (success ? 'Logged in successfully' : 'Login failed');

      if (success) {
        final token = body['accessToken'] as String?;
        final user = body['user'] as Map<String, dynamic>?;

        if (token != null && user != null) {
          _authToken = token;
          await StorageService.saveSession(token: token, user: user);
        }

        return ApiResponse(
          success: true,
          message: message,
          token: token,
          data: user,
        );
      } else {
        return ApiResponse(
          success: false,
          message: message,
        );
      }
    } catch (e) {
      return ApiResponse(
        success: false,
        message: 'Network error connecting to login service: $e',
      );
    }
  }

  /// Logout and clear credentials
  Future<void> logout() async {
    _authToken = null;
    await StorageService.clearSession();
  }

  /// Fetch providers from shared backend
  Future<List<dynamic>> getProviders() async {
    try {
      final response = await http.get(
        Uri.parse(ApiConstants.providers),
        headers: _headers,
      );
      if (response.statusCode == 200) {
        final data = json.decode(response.body);
        return data is List ? data : (data['data'] ?? []);
      }
    } catch (e) {
      debugPrint('Failed to load providers: $e');
    }
    return [];
  }
}
