import 'package:flutter/material.dart';
import '../../../core/constants/app_colors.dart';

class OrbitingFoodWidget extends StatelessWidget {
  const OrbitingFoodWidget({super.key});

  @override
  Widget build(BuildContext context) {
    return Center(
      child: SizedBox(
        height: 380,
        width: 360,
        child: Stack(
          alignment: Alignment.center,
          clipBehavior: Clip.none,
          children: [
          // Background soft radial peach glow
          Container(
            width: 320,
            height: 320,
            decoration: BoxDecoration(
              shape: BoxShape.circle,
              gradient: RadialGradient(
                colors: [
                  const Color(0xFFFBE4D5).withValues(alpha: 0.85),
                  const Color(0xFFFDEEE5).withValues(alpha: 0.4),
                  Colors.white.withValues(alpha: 0.0),
                ],
                stops: const [0.0, 0.6, 1.0],
              ),
            ),
          ),

          // Delicate orbit ring
          Container(
            width: 250,
            height: 250,
            decoration: BoxDecoration(
              shape: BoxShape.circle,
              border: Border.all(
                color: const Color(0xFFEBDCCE).withValues(alpha: 0.45),
                width: 1.2,
                strokeAlign: BorderSide.strokeAlignCenter,
              ),
            ),
          ),

          // --- Orbiting Food Circles ---

          // 1. Top: Stone-baked Pizza
          _buildFoodCircle(
            top: 15,
            left: null,
            right: null,
            bottom: null,
            size: 96,
            assetPath: 'assets/images/food_pizza.png',
            fallbackUrl:
                'https://images.unsplash.com/photo-1513104890138-7c749659a591?w=300&q=80',
          ),

          // 2. Top-Right: Gourmet Burger
          _buildFoodCircle(
            top: 75,
            right: 24,
            left: null,
            bottom: null,
            size: 78,
            assetPath: 'assets/images/food_burger.png',
            fallbackUrl:
                'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=300&q=80',
          ),

          // 3. Right: Creamy Noodles / Pasta
          _buildFoodCircle(
            top: 175,
            right: 28,
            left: null,
            bottom: null,
            size: 72,
            assetPath: 'assets/images/food_biryani.png',
            fallbackUrl:
                'https://images.unsplash.com/photo-1612927601601-6638404737ce?w=300&q=80',
          ),

          // 4. Bottom-Right: Fresh Platter / Sushi / South Indian
          _buildFoodCircle(
            bottom: 30,
            right: 55,
            left: null,
            top: null,
            size: 68,
            assetPath: 'assets/images/food_south_indian.png',
            fallbackUrl:
                'https://images.unsplash.com/photo-1579871494447-9811cf80d66c?w=300&q=80',
          ),

          // 5. Bottom: Decadent Strawberry Tart / Sweet Dessert
          _buildFoodCircle(
            bottom: 18,
            left: 95,
            right: null,
            top: null,
            size: 80,
            assetPath: 'assets/images/food_dessert.png',
            fallbackUrl:
                'https://images.unsplash.com/photo-1565958011703-44f9829ba187?w=300&q=80',
          ),

          // 6. Bottom-Left: Crispy Fried Snacks / Vada Pav
          _buildFoodCircle(
            bottom: 75,
            left: 20,
            right: null,
            top: null,
            size: 76,
            assetPath: 'assets/images/food_vada_pav.png',
            fallbackUrl:
                'https://images.unsplash.com/photo-1626777552726-4a6b54c97e46?w=300&q=80',
          ),

          // 7. Top-Left: Fresh Colorful Salad Bowl
          _buildFoodCircle(
            top: 85,
            left: 25,
            right: null,
            bottom: null,
            size: 76,
            assetPath: 'assets/images/food_vada.png',
            fallbackUrl:
                'https://images.unsplash.com/photo-1540420773420-3366772f4999?w=300&q=80',
          ),

          // --- Floating Dark Icon Circles ---
          // Top-Left: Storefront Icon
          _buildFloatingIcon(
            top: 45,
            left: 45,
            size: 38,
            icon: Icons.storefront_rounded,
          ),

          // Top-Right: Shopping Bag Icon
          _buildFloatingIcon(
            top: 48,
            right: 48,
            size: 38,
            icon: Icons.shopping_bag_outlined,
          ),

          // Bottom: Cutlery Icon
          _buildFloatingIcon(
            bottom: 20,
            right: 120,
            size: 40,
            icon: Icons.restaurant_rounded,
          ),

          // --- Sparkle Stars (✦) ---
          _buildSparkle(top: 35, left: 110, size: 14),
          _buildSparkle(top: 145, left: 18, size: 12),
          _buildSparkle(top: 140, right: 15, size: 14),
          _buildSparkle(bottom: 50, left: 65, size: 10),
          _buildSparkle(bottom: 75, right: 35, size: 12),

          // --- Center Pill Badge: "Cravings, Delivered" ---
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 7),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(24),
              boxShadow: [
                BoxShadow(
                  color: Colors.black.withValues(alpha: 0.08),
                  blurRadius: 16,
                  spreadRadius: 1,
                  offset: const Offset(0, 4),
                ),
              ],
            ),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Container(
                  width: 18,
                  height: 18,
                  decoration: const BoxDecoration(
                    color: AppColors.darkEspresso,
                    shape: BoxShape.circle,
                  ),
                  child: const Center(
                    child: Icon(
                      Icons.check_rounded,
                      size: 12,
                      color: Colors.white,
                    ),
                  ),
                ),
                const SizedBox(width: 8),
                const Text(
                  'Cravings, Delivered',
                  style: TextStyle(
                    fontSize: 12.5,
                    fontWeight: FontWeight.w700,
                    color: AppColors.darkEspresso,
                    letterSpacing: -0.2,
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    ),
  );
}

  Widget _buildFoodCircle({
    double? top,
    double? bottom,
    double? left,
    double? right,
    required double size,
    required String assetPath,
    required String fallbackUrl,
  }) {
    return Positioned(
      top: top,
      bottom: bottom,
      left: left,
      right: right,
      child: Container(
        width: size,
        height: size,
        decoration: BoxDecoration(
          shape: BoxShape.circle,
          color: Colors.white,
          boxShadow: [
            BoxShadow(
              color: Colors.black.withValues(alpha: 0.12),
              blurRadius: 12,
              spreadRadius: 0,
              offset: const Offset(0, 4),
            ),
          ],
          border: Border.all(color: Colors.white, width: 2.5),
        ),
        child: ClipOval(
          child: Image.asset(
            assetPath,
            fit: BoxFit.cover,
            errorBuilder: (context, error, stackTrace) => Image.network(
              fallbackUrl,
              fit: BoxFit.cover,
            ),
          ),
        ),
      ),
    );
  }

  Widget _buildFloatingIcon({
    double? top,
    double? bottom,
    double? left,
    double? right,
    required double size,
    required IconData icon,
  }) {
    return Positioned(
      top: top,
      bottom: bottom,
      left: left,
      right: right,
      child: Container(
        width: size,
        height: size,
        decoration: BoxDecoration(
          color: AppColors.darkEspresso,
          shape: BoxShape.circle,
          boxShadow: [
            BoxShadow(
              color: Colors.black.withValues(alpha: 0.2),
              blurRadius: 8,
              offset: const Offset(0, 3),
            ),
          ],
        ),
        child: Center(
          child: Icon(
            icon,
            size: size * 0.48,
            color: Colors.white,
          ),
        ),
      ),
    );
  }

  Widget _buildSparkle({
    double? top,
    double? bottom,
    double? left,
    double? right,
    required double size,
  }) {
    return Positioned(
      top: top,
      bottom: bottom,
      left: left,
      right: right,
      child: Text(
        '✦',
        style: TextStyle(
          color: const Color(0xFFD49B60).withValues(alpha: 0.85),
          fontSize: size,
          fontWeight: FontWeight.bold,
        ),
      ),
    );
  }
}
