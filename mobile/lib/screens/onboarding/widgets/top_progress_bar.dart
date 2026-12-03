import 'package:flutter/material.dart';
import '../../../core/constants/app_colors.dart';

class TopProgressBar extends StatelessWidget {
  final int currentIndex;
  final int totalCount;
  final VoidCallback? onBack;

  const TopProgressBar({
    super.key,
    required this.currentIndex,
    this.totalCount = 3,
    this.onBack,
  });

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 8),
      child: Stack(
        alignment: Alignment.center,
        children: [
          // Optional back button on left
          if (currentIndex > 0)
            Align(
              alignment: Alignment.centerLeft,
              child: GestureDetector(
                onTap: onBack,
                child: Container(
                  width: 44,
                  height: 44,
                  decoration: BoxDecoration(
                    color: Colors.white,
                    shape: BoxShape.circle,
                    border: Border.all(
                      color: AppColors.subtleBorder,
                      width: 1,
                    ),
                    boxShadow: [
                      BoxShadow(
                        color: Colors.black.withValues(alpha: 0.04),
                        blurRadius: 10,
                        offset: const Offset(0, 2),
                      ),
                    ],
                  ),
                  child: const Center(
                    child: Icon(
                      Icons.arrow_back_ios_new_rounded,
                      size: 16,
                      color: AppColors.darkEspresso,
                    ),
                  ),
                ),
              ),
            ),

          // Centered segmented progress bar
          Row(
            mainAxisSize: MainAxisSize.min,
            children: List.generate(totalCount, (index) {
              final bool isActive = index == currentIndex;
              return AnimatedContainer(
                duration: const Duration(milliseconds: 300),
                curve: Curves.easeInOut,
                margin: const EdgeInsets.symmetric(horizontal: 4),
                width: isActive ? 34 : 34,
                height: 4,
                decoration: BoxDecoration(
                  color: isActive
                      ? AppColors.indicatorActive
                      : AppColors.indicatorInactive,
                  borderRadius: BorderRadius.circular(4),
                ),
              );
            }),
          ),
        ],
      ),
    );
  }
}
