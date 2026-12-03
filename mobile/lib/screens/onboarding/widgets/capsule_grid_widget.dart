import 'package:flutter/material.dart';
import '../../../core/constants/app_colors.dart';

class CapsuleGridWidget extends StatelessWidget {
  const CapsuleGridWidget({super.key});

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
                  const Color(0xFFFBE4D5).withValues(alpha: 0.65),
                  const Color(0xFFFDEEE5).withValues(alpha: 0.35),
                  Colors.white.withValues(alpha: 0.0),
                ],
                stops: const [0.0, 0.6, 1.0],
              ),
            ),
          ),

          // 3 Columns x 2 Rows Capsule Grid
          Positioned(
            top: 15,
            child: SizedBox(
              width: 300,
              height: 330,
              child: Column(
                children: [
                  // Row 1
                  Expanded(
                    child: Row(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        _buildCapsule(
                          asset: 'assets/images/food_pizza.png',
                          fallback:
                              'https://images.unsplash.com/photo-1513104890138-7c749659a591?w=300&q=80',
                        ),
                        const SizedBox(width: 10),
                        _buildCapsule(
                          asset: 'assets/images/provider_1.png',
                          fallback:
                              'https://images.unsplash.com/photo-1543610892-0b1f7e6d8ac1?w=300&q=80',
                        ),
                        const SizedBox(width: 10),
                        _buildCapsule(
                          asset: 'assets/images/food_south_indian.png',
                          fallback:
                              'https://images.unsplash.com/photo-1579871494447-9811cf80d66c?w=300&q=80',
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 10),
                  // Row 2
                  Expanded(
                    child: Row(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        _buildCapsule(
                          asset: 'assets/images/provider_3.png',
                          fallback:
                              'https://images.unsplash.com/photo-1554151228-14d9def656e4?w=300&q=80',
                        ),
                        const SizedBox(width: 10),
                        _buildCapsule(
                          asset: 'assets/images/food_burger.png',
                          fallback:
                              'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=300&q=80',
                        ),
                        const SizedBox(width: 10),
                        _buildCapsule(
                          asset: 'assets/images/provider_4.png',
                          fallback:
                              'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=300&q=80',
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),

          // Floating Badge 1: Shopping Bag
          _buildFloatingIcon(
            top: 155,
            left: 82,
            size: 34,
            icon: Icons.shopping_bag_outlined,
          ),

          // Floating Badge 2: Delivery Scooter
          _buildFloatingIcon(
            top: 155,
            right: 140,
            size: 34,
            icon: Icons.two_wheeler_rounded,
          ),

          // Floating Badge 3: Star / Quality checkmark
          _buildFloatingIcon(
            top: 155,
            right: 58,
            size: 34,
            icon: Icons.verified_outlined,
          ),

          // Sparkles
          _buildSparkle(top: 25, right: 20, size: 14),
          _buildSparkle(top: 130, left: 16, size: 12),
          _buildSparkle(bottom: 30, right: 25, size: 13),
          _buildSparkle(bottom: 60, left: 24, size: 11),
        ],
      ),
    ),
  );
}

  Widget _buildCapsule({required String asset, required String fallback}) {
    return Container(
      width: 90,
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(48),
        border: Border.all(color: Colors.white, width: 2),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.09),
            blurRadius: 10,
            offset: const Offset(0, 4),
          ),
        ],
      ),
      child: ClipRRect(
        borderRadius: BorderRadius.circular(46),
        child: Image.asset(
          asset,
          fit: BoxFit.cover,
          errorBuilder: (context, error, stackTrace) => Image.network(
            fallback,
            fit: BoxFit.cover,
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
