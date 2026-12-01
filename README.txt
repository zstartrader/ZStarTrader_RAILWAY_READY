Z STAR TRADER - INTEGRATED LOCAL PACKAGE
========================================

1. Extract the ZIP to a normal folder (do not run inside the ZIP).
2. Install Node.js LTS if it is not already installed.
3. Double-click start.bat.
4. Website: http://localhost:3100/
5. Admin panel: http://localhost:3100/admin

ADMIN PASSWORD
Default for first run: ChangeMe-Admin-2026!
Change it before sharing the server publicly by setting ADMIN_PASSWORD in the Windows environment before starting Node:
  set ADMIN_PASSWORD=Your-Long-Unique-Password
  node server.js

DATA
The server creates data.json automatically. Keep a backup of this file.
Passwords are stored as salted scrypt hashes; the admin panel intentionally does not reveal raw passwords.
The database is a local JSON file for this portable package. For public production hosting, move to a managed database, HTTPS, stronger admin authentication, and regular backups.

NETWORK / MOBILE
For another device on the same Wi-Fi/LAN, open http://YOUR-LAPTOP-IP:3100/
Allow Node.js through Windows Firewall on private networks. Do not expose port 3100 directly to the public internet.

CURRENT FLOWS
- Register/login are verified by the server, not browser localStorage.
- Admin can search users, assign passkeys, update simulated balances, and delete users.
- Dashboard passkey unlock checks the server.
- Deposit submission is sent to the server and shown in Admin for 30 minutes.
- Withdrawal submission is sent to Admin for review; approval creates a VIP review item.
- VIP Active/Pending decisions are saved on the server.

IMPORTANT
This is a demo/administrative workflow, not a payment processor. Deposit proof and Binance UID are user-submitted information and must be independently verified. Simulated balances are not real funds.


LATEST DASHBOARD / DEPOSIT RULES
- Admin deposit approval creates the passkey + UID and activates the dashboard automatically on the user's next server sync/login.
- New passkey simulated balance starts at 0.
- Admin chooses the dashboard tier: $100, $300, $500, or $1000. This is a demo tier label, not a deposit balance.
- Only one deposit can be approved per account. Further deposit submissions are rejected by the server and the Deposit menu is hidden after activation.
- This is a simulated demo workflow, not a real trading or payment service.

FIFTH SERVICE - PASSKEY BACKUP
- Open Admin Panel and select PASSKEY BACKUP (5).
- Enter a backup Passkey, UID, allowed dashboard count, and tier, then SAVE.
- A user must first register/login with their own Gmail/password and enter the backup Passkey on the dashboard.
- The server checks the backup inventory and binds that passkey to the currently authenticated account ID. It does not bind by browser email text.
- Each successful activation is recorded against that account ID and email. The configured dashboard count is enforced server-side; once reached, further activation is rejected.
- Each account receives its own account-bound passkey record and starts with simulated balance 0.
- Existing deposit-issued passkeys continue to work as before. The backup inventory is a separate admin-managed source.


DIRECT SERVER REQUEST UPDATE:
Deposit and withdrawal requests continue to POST directly to the server API using the logged-in user's bearer token. Successful submissions no longer show the browser alert/toast saying the request was sent to localhost:3100. Error alerts remain so failed requests are visible.
