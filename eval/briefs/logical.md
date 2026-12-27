Structure of the new booking service (before products are chosen)

The cloud vendor and the products are not decided yet. This note is by role only.

- Customers book in the mobile app. The app calls the booking service through an API gateway.
- The booking service stores bookings in a database and checks seat availability in a cache first.
- A confirmed booking is put on a message queue. A notification worker takes it from the queue and sends an email, through an external email provider.
- Administrators look up bookings in the booking service from an admin screen in a web browser.
- Search will be added in phase 2.
- Budget meeting: next week.
