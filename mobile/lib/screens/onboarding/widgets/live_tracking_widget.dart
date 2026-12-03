import 'package:flutter/material.dart';
import '../../../core/constants/app_colors.dart';

class LiveTrackingWidget extends StatelessWidget {
  const LiveTrackingWidget({super.key});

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
                  const Color(0xFFFBE4D5).withValues(alpha: 0.6),
                  const Color(0xFFFDEEE5).withValues(alpha: 0.3),
                  Colors.white.withValues(alpha: 0.0),
                ],
                stops: const [0.0, 0.6, 1.0],
              ),
            ),
          ),

          // Central Stylized Phone Mockup Card
          Positioned(
            top: 15,
            child: Container(
              width: 250,
              height: 290,
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(32),
                border: Border.all(color: const Color(0xFFEDE4DC), width: 1.5),
                boxShadow: [
                  BoxShadow(
                    color: Colors.black.withValues(alpha: 0.08),
                    blurRadius: 24,
                    offset: const Offset(0, 10),
                  ),
                ],
              ),
              child: ClipRRect(
                borderRadius: BorderRadius.circular(30),
                child: Stack(
                  children: [
                    // Simulated Map Background (Soft Roads and Parks)
                    CustomPaint(
                      size: const Size(250, 290),
                      painter: _MapBackgroundPainter(),
                    ),

                    // Top phone notch / status header
                    Positioned(
                      top: 8,
                      left: 14,
                      right: 14,
                      child: Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          const Text(
                            '9:41',
                            style: TextStyle(
                              fontSize: 10,
                              fontWeight: FontWeight.bold,
                              color: AppColors.primaryText,
                            ),
                          ),
                          Container(
                            width: 18,
                            height: 18,
                            decoration: const BoxDecoration(
                              color: Color(0xFFE8F5E9),
                              shape: BoxShape.circle,
                            ),
                            child: const Center(
                              child: Icon(
                                Icons.arrow_back_ios_new_rounded,
                                size: 9,
                                color: Color(0xFF2E7D32),
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),

                    // Storefront Icon Pin
                    Positioned(
                      top: 48,
                      left: 20,
                      child: Container(
                        width: 26,
                        height: 26,
                        decoration: const BoxDecoration(
                          color: AppColors.darkEspresso,
                          shape: BoxShape.circle,
                        ),
                        child: const Center(
                          child: Icon(
                            Icons.storefront_rounded,
                            size: 14,
                            color: Colors.white,
                          ),
                        ),
                      ),
                    ),

                    // Delivery Scooter along path
                    Positioned(
                      top: 148,
                      left: 110,
                      child: Container(
                        width: 24,
                        height: 24,
                        decoration: BoxDecoration(
                          color: Colors.white,
                          shape: BoxShape.circle,
                          boxShadow: [
                            BoxShadow(
                              color: Colors.black.withValues(alpha: 0.15),
                              blurRadius: 6,
                            ),
                          ],
                        ),
                        child: const Center(
                          child: Icon(
                            Icons.two_wheeler_rounded,
                            size: 14,
                            color: AppColors.darkEspresso,
                          ),
                        ),
                      ),
                    ),

                    // Home Pin
                    Positioned(
                      bottom: 40,
                      right: 48,
                      child: Container(
                        width: 26,
                        height: 26,
                        decoration: const BoxDecoration(
                          color: Color(0xFFE59453),
                          shape: BoxShape.circle,
                        ),
                        child: const Center(
                          child: Icon(
                            Icons.home_rounded,
                            size: 14,
                            color: Colors.white,
                          ),
                        ),
                      ),
                    ),

                    // Floating Card 1: "Your Order Is On Its Way"
                    Positioned(
                      top: 25,
                      right: 12,
                      child: _buildFloatingStatusCard(
                        icon: Icons.two_wheeler_rounded,
                        title: 'Your Order Is On Its Way',
                        subtitle: 'Your rider is heading to you',
                        badgeText: 'On the way',
                        badgeBg: const Color(0xFFE9F8EE),
                        badgeFg: const Color(0xFF24954F),
                      ),
                    ),

                    // Floating Card 2: "Arriving in 15 Minutes"
                    Positioned(
                      top: 105,
                      right: 12,
                      child: _buildFloatingStatusCard(
                        icon: Icons.access_time_rounded,
                        title: 'Arriving in 15 Minutes',
                        subtitle: 'Fresh food, direct at your door',
                        badgeText: '15 min',
                        badgeBg: const Color(0xFFFFF2E6),
                        badgeFg: const Color(0xFFDE7019),
                      ),
                    ),

                    // Floating Card 3: "Alex is delivering"
                    Positioned(
                      bottom: 65,
                      right: 12,
                      child: Container(
                        width: 140,
                        padding: const EdgeInsets.symmetric(
                            horizontal: 8, vertical: 6),
                        decoration: BoxDecoration(
                          color: Colors.white,
                          borderRadius: BorderRadius.circular(16),
                          boxShadow: [
                            BoxShadow(
                              color: Colors.black.withValues(alpha: 0.08),
                              blurRadius: 10,
                              offset: const Offset(0, 3),
                            ),
                          ],
                        ),
                        child: Row(
                          children: [
                            ClipOval(
                              child: Image.asset(
                                'assets/images/provider_1.png',
                                width: 26,
                                height: 26,
                                fit: BoxFit.cover,
                                errorBuilder: (context, error, stackTrace) =>
                                    Container(
                                  width: 26,
                                  height: 26,
                                  color: AppColors.subtleBorder,
                                  child: const Icon(Icons.person, size: 16),
                                ),
                              ),
                            ),
                            const SizedBox(width: 6),
                            const Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  Text(
                                    'Alex is delivering',
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: TextStyle(
                                      fontSize: 9.5,
                                      fontWeight: FontWeight.w700,
                                      color: AppColors.primaryText,
                                    ),
                                  ),
                                  Text(
                                    'Your delivery partner',
                                    maxLines: 1,
                                    style: TextStyle(
                                      fontSize: 7.5,
                                      color: AppColors.secondaryText,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),

          // Bottom row of 5 circular thumbnail badges as shown in screenshot
          Positioned(
            bottom: 6,
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                _buildSmallBadge(
                  asset: 'assets/images/food_pizza.png',
                  fallback:
                      'https://images.unsplash.com/photo-1513104890138-7c749659a591?w=100&q=80',
                ),
                _buildSmallBadge(
                  asset: 'assets/images/food_burger.png',
                  fallback:
                      'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=100&q=80',
                ),
                _buildSmallBadge(
                  asset: 'assets/images/food_south_indian.png',
                  fallback:
                      'https://images.unsplash.com/photo-1579871494447-9811cf80d66c?w=100&q=80',
                ),
                _buildSmallBadge(
                  asset: 'assets/images/provider_2.png',
                  fallback:
                      'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=100&q=80',
                ),
                _buildSmallBadge(
                  asset: 'assets/images/food_biryani.png',
                  fallback:
                      'https://images.unsplash.com/photo-1612927601601-6638404737ce?w=100&q=80',
                ),
              ],
            ),
          ),

          // Sparkles
          _buildSparkle(top: 30, right: 35, size: 14),
          _buildSparkle(top: 140, left: 30, size: 12),
          _buildSparkle(bottom: 70, right: 30, size: 13),
        ],
      ),
    ),
  );
}

  Widget _buildFloatingStatusCard({
    required IconData icon,
    required String title,
    required String subtitle,
    required String badgeText,
    required Color badgeBg,
    required Color badgeFg,
  }) {
    return Container(
      width: 148,
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 7),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(16),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.08),
            blurRadius: 10,
            offset: const Offset(0, 3),
          ),
        ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        children: [
          Row(
            children: [
              Icon(icon, size: 13, color: AppColors.primaryText),
              const SizedBox(width: 4),
              Expanded(
                child: Text(
                  title,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    fontSize: 8.5,
                    fontWeight: FontWeight.w700,
                    color: AppColors.primaryText,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 2),
          Text(
            subtitle,
            maxLines: 1,
            style: const TextStyle(
              fontSize: 7,
              color: AppColors.secondaryText,
            ),
          ),
          const SizedBox(height: 4),
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
            decoration: BoxDecoration(
              color: badgeBg,
              borderRadius: BorderRadius.circular(10),
            ),
            child: Text(
              badgeText,
              style: TextStyle(
                fontSize: 7.5,
                fontWeight: FontWeight.w700,
                color: badgeFg,
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildSmallBadge({required String asset, required String fallback}) {
    return Container(
      margin: const EdgeInsets.symmetric(horizontal: 4),
      width: 36,
      height: 36,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        color: Colors.white,
        border: Border.all(color: Colors.white, width: 2),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.08),
            blurRadius: 6,
            offset: const Offset(0, 2),
          ),
        ],
      ),
      child: ClipOval(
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

class _MapBackgroundPainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    // Light map background
    final bgPaint = Paint()..color = const Color(0xFFF3F7F2);
    canvas.drawRect(Rect.fromLTWH(0, 0, size.width, size.height), bgPaint);

    // Green parks
    final parkPaint = Paint()..color = const Color(0xFFE4EDE1);
    canvas.drawRRect(
      RRect.fromRectAndRadius(
        Rect.fromLTWH(size.width * 0.05, size.height * 0.1, 70, 90),
        const Radius.circular(18),
      ),
      parkPaint,
    );
    canvas.drawRRect(
      RRect.fromRectAndRadius(
        Rect.fromLTWH(size.width * 0.15, size.height * 0.6, 80, 80),
        const Radius.circular(20),
      ),
      parkPaint,
    );

    // Roads
    final roadPaint = Paint()
      ..color = Colors.white
      ..strokeWidth = 10
      ..style = PaintingStyle.stroke
      ..strokeCap = StrokeCap.round;

    final roadPath1 = Path()
      ..moveTo(0, size.height * 0.3)
      ..lineTo(size.width, size.height * 0.38);
    canvas.drawPath(roadPath1, roadPaint);

    final roadPath2 = Path()
      ..moveTo(size.width * 0.3, 0)
      ..lineTo(size.width * 0.35, size.height);
    canvas.drawPath(roadPath2, roadPaint);

    // Delivery S-Curve Route
    final routePaint = Paint()
      ..color = const Color(0xFF704226)
      ..strokeWidth = 3.0
      ..style = PaintingStyle.stroke
      ..strokeCap = StrokeCap.round;

    final routePath = Path()
      ..moveTo(33, 72)
      ..cubicTo(35, 120, 115, 110, 120, 160)
      ..cubicTo(125, 210, 205, 200, 205, 250);
    canvas.drawPath(routePath, routePaint);
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}
