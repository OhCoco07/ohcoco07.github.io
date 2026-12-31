# OH! COCO ordering site

## 1. Google Sheet (5 steps)
1. Create a Google Sheet. **Extensions > Apps Script**. Delete what's there, paste `apps-script/Code.gs`, Save.
2. Choose `setup` in the toolbar, click **Run**, allow access. An `Orders` tab appears.
   - Using your existing tab? Rename it `Orders`. Headers must be in row 1.
   - The previous `Orders` layout is migrated by adding **Order Total** and calculating existing totals using the current prices. Other incompatible layouts are replaced.
3. **Deploy > New deployment > Web app**. Execute as: **Me**. Who has access: **Anyone**.
4. Copy the link ending in `/exec`.
5. Paste it into `SCRIPT_URL` in `config.js`.

Changed Code.gs later? **Deploy > Manage deployments > Edit > New version**.

## 2. Photos
Add these to the `images` folder (square photos work best):
`oreo-crunch.jpg`, `brownie-overload.jpg`, `snick-treat.jpg`, `nutty-affair.jpg`

## 3. GitHub Pages
1. Create a new public repository (keeps your Lovable code safe).
2. **Add file > Upload files**: drag in everything inside this folder. Commit.
3. **Settings > Pages > Deploy from a branch > main > / (root) > Save**.
4. Wait a few minutes; your link shows on the same page.

Place one test order and check the sheet.

## How the sheet is filled
| Column | Value |
|---|---|
| Order Date | Date selected at checkout |
| Full Name | Customer name from checkout |
| Flavour Qty columns | Quantities from the cart |
| Total Pieces | Sum of flavour quantities |
| Boxes | Number of combo boxes, plus the box quantity selected in the cart |
| Order Total | Cost of the ordered flavours; boxes are free |
| Payment Mode | Selected at checkout: Cash or Online |

Keep the sheet private: it contains customer names and order details.
The order link is public, so delete any junk rows you see.
