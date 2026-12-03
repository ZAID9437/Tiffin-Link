import 'package:flutter_test/flutter_test.dart';
import 'package:tiffinlink_app/main.dart';

void main() {
  testWidgets('App renders splash screen and transitions to onboarding',
      (WidgetTester tester) async {
    await tester.pumpWidget(const TiffinLinkApp());

    // Expect splash screen initial branding
    expect(find.text('Fresh Home-Cooked Meals, Delivered Daily'), findsOneWidget);

    // Advance timer past splash duration
    await tester.pump(const Duration(milliseconds: 2500));
    await tester.pumpAndSettle();

    // Expect onboarding first page to be presented
    expect(find.text("Discover Food\nYou'll Love"), findsOneWidget);
    expect(find.text('Next'), findsOneWidget);
  });
}
