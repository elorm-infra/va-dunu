import { DatabaseSync } from 'node:sqlite';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DB_PATH = process.env.VA_DUNU_DB_PATH || join(__dirname, 'va-dunu.sqlite');

export const db = new DatabaseSync(DB_PATH);

export function initDatabase() {
  db.exec(`
    PRAGMA journal_mode = WAL;

    CREATE TABLE IF NOT EXISTS forge_batches (
      sku TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      batch_code TEXT NOT NULL,
      total_allocation INTEGER NOT NULL,
      reserved_count INTEGER NOT NULL,
      full_price_usd INTEGER NOT NULL,
      deposit_usd INTEGER NOT NULL,
      ship_window TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS preorders (
      id TEXT PRIMARY KEY,
      sku TEXT NOT NULL,
      serial_number INTEGER NOT NULL,
      finish TEXT NOT NULL,
      payment_plan TEXT NOT NULL,
      amount_charged_usd INTEGER NOT NULL,
      hub_id TEXT NOT NULL,
      currency_code TEXT NOT NULL,
      customer_name TEXT NOT NULL,
      customer_email TEXT NOT NULL,
      city TEXT NOT NULL,
      stripe_intent_id TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      hub_id TEXT NOT NULL,
      currency_code TEXT NOT NULL,
      items_json TEXT NOT NULL,
      subtotal_usd INTEGER NOT NULL,
      shipping_usd INTEGER NOT NULL,
      total_usd INTEGER NOT NULL,
      bulk_supply_usd INTEGER NOT NULL,
      platform_fee_usd INTEGER NOT NULL,
      partner_payout_usd INTEGER NOT NULL,
      stripe_intent_id TEXT NOT NULL,
      stripe_transfer_group TEXT NOT NULL,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS partner_dispatch (
      id TEXT PRIMARY KEY,
      event_name TEXT NOT NULL,
      hub_id TEXT NOT NULL,
      city TEXT NOT NULL,
      partner_name TEXT NOT NULL,
      guests INTEGER NOT NULL,
      playbook_title TEXT NOT NULL,
      event_date_label TEXT NOT NULL,
      stage TEXT NOT NULL,
      order_total_usd INTEGER NOT NULL,
      bulk_supply_revenue_usd INTEGER NOT NULL,
      platform_fee_usd INTEGER NOT NULL,
      partner_payout_usd INTEGER NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS partner_applications (
      id TEXT PRIMARY KEY,
      kitchen_name TEXT NOT NULL,
      city TEXT NOT NULL,
      hub_id TEXT NOT NULL,
      email TEXT,
      specialty TEXT,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS qr_batches (
      code TEXT PRIMARY KEY,
      product_id TEXT NOT NULL,
      recipe_id TEXT NOT NULL,
      default_guests INTEGER NOT NULL,
      origin_trace TEXT NOT NULL,
      packed_at_hub TEXT NOT NULL,
      fresh_date TEXT NOT NULL,
      heat_profile TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS cook_logs (
      recipe_id TEXT PRIMARY KEY,
      date TEXT NOT NULL,
      cook_mode_used TEXT NOT NULL,
      guests_cooked_for INTEGER NOT NULL,
      rating INTEGER NOT NULL,
      notes TEXT NOT NULL,
      verdict TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS grocery_handoffs (
      id TEXT PRIMARY KEY,
      mode TEXT NOT NULL,
      provider_id TEXT NOT NULL,
      provider_name TEXT NOT NULL,
      hub_id TEXT NOT NULL,
      title TEXT NOT NULL,
      item_count INTEGER NOT NULL,
      estimated_grocery_usd INTEGER NOT NULL,
      affiliate_est_usd REAL NOT NULL,
      idp_mode TEXT NOT NULL,
      checkout_url TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS host_bookings (
      id TEXT PRIMARY KEY,
      partner_id TEXT NOT NULL,
      partner_name TEXT NOT NULL,
      hub_id TEXT NOT NULL,
      city TEXT NOT NULL,
      occasion TEXT NOT NULL,
      service_mode TEXT NOT NULL,
      guests INTEGER NOT NULL,
      event_date TEXT NOT NULL,
      serve_time TEXT NOT NULL,
      host_name TEXT NOT NULL,
      host_email TEXT NOT NULL,
      total_usd INTEGER NOT NULL,
      deposit_usd INTEGER NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS chef_reviews (
      id TEXT PRIMARY KEY,
      partner_id TEXT NOT NULL,
      host_name TEXT NOT NULL,
      city TEXT NOT NULL,
      occasion TEXT NOT NULL,
      guests INTEGER NOT NULL,
      rating INTEGER NOT NULL,
      quote TEXT NOT NULL,
      repeat_host INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS commissary_reservations (
      id TEXT PRIMARY KEY,
      kitchen_id TEXT NOT NULL,
      kitchen_name TEXT NOT NULL,
      hub_id TEXT NOT NULL,
      partner_name TEXT NOT NULL,
      plan_type TEXT NOT NULL,
      shift_label TEXT NOT NULL,
      shift_date TEXT NOT NULL,
      walk_in_bulk_drop INTEGER NOT NULL DEFAULT 1,
      total_usd INTEGER NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS kit_reviews (
      id TEXT PRIMARY KEY,
      kit_id TEXT NOT NULL,
      cook_name TEXT NOT NULL,
      city TEXT NOT NULL,
      tier_cooked TEXT NOT NULL,
      rating INTEGER NOT NULL,
      quote TEXT NOT NULL,
      first_time_cook INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );
  `);

  // Seed / migrate Va Dunu Forge Founding Batch #001 allocations (idempotent; keeps live reservation counts)
  const insertBatch = db.prepare(`
    INSERT OR IGNORE INTO forge_batches (sku, name, batch_code, total_allocation, reserved_count, full_price_usd, deposit_usd, ship_window)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const syncCatalog = db.prepare(`
    UPDATE forge_batches SET name = ?, full_price_usd = ?, deposit_usd = ?, ship_window = ? WHERE sku = ?
  `);
  const seedBatches = [
    ['FORGE-01', 'FORGE 01: Wide-Floor Jollof Dutch Oven (7.5 qt)', 'Batch #001', 500, 318, 185, 45, 'Ships Q2 2027'],
    ['FORGE-02', 'FORGE 02: Kpando Ribbed Asanka & Tapoli Vessel', 'Batch #001', 300, 204, 68, 20, 'Ships Q2 2027'],
    ['FORGE-03', 'FORGE 03: Two-Zone Fire & Whole-Fish Hardware Kit', 'Batch #001', 250, 162, 94, 25, 'Ships Q2 2027'],
    ['FORGE-04', 'FORGE 04: Banku Ta Hardwood Paddle & Crisp-Fry Rack', 'Batch #001', 400, 241, 46, 15, 'Ships Q2 2027'],
    ['FORGE-05', 'FORGE 05: Volta Damascus Chef Knife (8 in)', 'Batch #001', 350, 211, 148, 35, 'Ships Q2 2027'],
    ['FORGE-06', 'FORGE 06: End-Grain Iroko & Walnut Cutting Board', 'Batch #001', 300, 176, 128, 30, 'Ships Q2 2027'],
    ['FORGE-SUITE', 'FORGE COMPLETE: Founding Chef 6-Piece Suite', 'Founder #001', 100, 64, 569, 135, 'Priority Q2 2027'],
  ];
  for (const row of seedBatches) {
    insertBatch.run(...row);
    syncCatalog.run(row[1], row[5], row[6], row[7], row[0]);
  }

  // Seed initial live partner dispatch queue if empty
  const dispatchCount = db.prepare('SELECT COUNT(*) as c FROM partner_dispatch').get().c;
  if (dispatchCount === 0) {
    const insertDispatch = db.prepare(`
      INSERT INTO partner_dispatch (
        id, event_name, hub_id, city, partner_name, guests, playbook_title, event_date_label,
        stage, order_total_usd, bulk_supply_revenue_usd, platform_fee_usd, partner_payout_usd, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const now = new Date().toISOString();
    const seedDispatch = [
      ['ORD-AU-904', 'Bondi Sunset 24-Guest Jollof & Fire Table', 'au', 'Sydney', 'Harbour Hearth Ghanaian Kitchen', 24, 'Casual Ghana Cookout', 'Sat 6:00 PM AEST', 'Bulk kit shipped', 912, 264, 109, 539, now],
      ['ORD-UK-418', 'Shoreditch Studio 35-Guest Waakye Lunch', 'uk', 'London', 'Thames Gold Kitchen Collective', 35, 'Big Waakye Weekend', 'Sun 1:00 PM BST', 'Prep in progress', 1120, 315, 134, 671, now],
      ['ORD-US-772', 'Bethesda Backyard 20-Guest Chichinga Night', 'us', 'Washington DC', 'Potomac Spice & Fire Partners', 20, 'Casual Ghana Cookout', 'Sat 5:30 PM EDT', 'Temp check verified', 760, 210, 91, 459, now],
      ['ORD-CA-231', 'Toronto 30-Guest Sunday Palm-Nut Feast', 'ca', 'Toronto', 'Lakefront Ewe & Akan Kitchen', 30, 'Sunday Soup & Fufu Table', 'Sun 4:00 PM EDT', 'Dispatched', 1080, 300, 130, 650, now],
    ];
    for (const row of seedDispatch) {
      insertDispatch.run(...row);
    }
  }

  // Seed authentic QR batch provenance codes idempotently across all 6 Meal Kits
  const insertQr = db.prepare(`
    INSERT OR IGNORE INTO qr_batches (code, product_id, recipe_id, default_guests, origin_trace, packed_at_hub, fresh_date, heat_profile)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const seedQr = [
    ['VD-JLF-2604', 'KIT-JOLLOF', 'VD-009', 6, 'Volta shallots, plum tomato reduction & aged Golden Sella basmati', 'Ambient retort sealed · Ready for 45-min express cook', 'Best through Aug 2027', 'House Medium Scotch Bonnet'],
    ['VD-WKY-2611', 'KIT-WAAKYE', 'VD-010', 6, 'Northern Ghana sun-dried sorghum leaves, black-eyed peas & roasted cassava gari', 'Ambient sealed · Ready for 50-min express cook', 'Best through Nov 2027', 'House Medium + Mahogany Shito jar'],
    ['VD-CHX-2619', 'KIT-CHICHINGA', 'VD-031', 8, 'Tamale roasted groundnut suya crust, smoked hwentia & ruby hibiscus concentrate', 'Fire kit sealed · Ready for 30-min live grill', 'Best through Jun 2027', 'Smoky Peanut-Ginger Medium'],
    ['VD-BNK-2608', 'KIT-BANKU', 'VD-015', 4, '2:1 calibrated fermented corn-cassava flour & coastal kpakpo herb paste', 'Ambient sealed · Saves 3 days fermentation', 'Best through Sep 2027', 'Coastal Aromatic Mild-Medium'],
    ['VD-RDR-2614', 'KIT-REDRED', 'VD-012', 6, 'Single-origin Volta Zomi red palm oil, quick-cook cowpeas & toasted gari', '100% plant-based · Ready for 35-min express cook', 'Best through Oct 2027', 'Warm Savory Mild'],
    ['VD-SUP-2622', 'KIT-SOUPS', 'VD-022', 6, 'Single-origin Ghanaian palm nut cream, stone-milled roasted groundnut paste & whole prekese pods', 'Double-pot ambient box · Eliminates palm fruit pounding', 'Best through Dec 2027', 'Rich Aromatic Mild + Scotch Bonnet Sachet'],
  ];
  for (const row of seedQr) {
    insertQr.run(...row);
  }
}

initDatabase();
