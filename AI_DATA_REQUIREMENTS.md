# TiffinLink AI Data Requirements & MongoDB Inventory

Audited directly against the live `tiffinlink` MongoDB database (53 collections total).

| Collection | Records | Key AI Fields & Missing % | Historical Coverage | Data Quality Notes & AI Use |
| :--- | :---: | :--- | :--- | :--- |
| `orders` | 37 | `providerId` (0%), `customerId` (8%), `tiffinCategory` (0%), `totalAmount` (0%), `status` (0%), `deliverySlot` (3%), `createdAt` (0%) | 2026-09-12 to 2026-10-27 | Primary source for demand forecasting, provider reliability, meal history, and anomaly detection. |
| `providers` | 9 | `name` (0%), `cuisines` (44%), `rating` (0%), `avgPrepTime` (67%), `mealPrice` (44%), `isAcceptingOrders` (44%), `address.lat/lng` (67%) | 2026-08-14 to 2026-10-17 | GeoJSON `location.coordinates` used as fallback when `address.lat/lng` is missing. Missing fields are flagged in `missing_fields` rather than fabricated. |
| `tiffinitems` | 27 | `providerId` (0%), `name` (0%), `category` (0%), `price` (0%), `isAvailable` (0%) | 2026-10-17 | Complete catalog for content-based meal recommendations. |
| `reviews` | 21 | `providerId` (0%), `rating` (0%), `foodQualityRating` (0%), `deliveryRating` (0%), `createdAt` (0%) | 2026-09-08 to 2026-10-20 | Used for preference scoring, avoiding poorly rated meals, and review-burst checks. |
| `deliveryrequests` | 30 | `providerId` (0%), `status` (0%), `distanceKm` (3%), `etaMinutes` (3%), `assignedDriver.driverId` (13%), `createdAt` (97%) | 2026-09-13 | `createdAt` is missing on 97% of existing docs; ETA regression uses `distanceKm` and `etaMinutes` directly. |
| `drivers` | 2 | `driverId` (0%), `status` (0%), `rating` (0%), `activeDeliveries` (0%), `currentLocation.lat` (50%) | 2026-08-16 to 2026-10-12 | Used for driver suitability, overload detection (`activeDeliveries >= 3`), and distance-to-pickup. |
| `users` | 12 | `role` (0%), `preferences.dietary` (75%), `savedAddresses` (50%) | 2026-08-14 to 2026-10-21 | Cold-start onboarding preferences; missing preferences fall back to neutral scoring. |
| `mealrequests` | 6 | `mealType` (0%), `category` (0%), `budget` (0%), `matchingStatus` (33%), `createdAt` (0%) | 2026-09-12 to 2026-10-21 | Existing concierge matching records preserved. |
