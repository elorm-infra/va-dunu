-- Va Dunu — Idempotent Production Seed Data for Supabase Postgres
-- Safe to re-run: preserves live forge_batches.reserved_count and existing dispatch rows.

insert into public.forge_batches (
  sku, name, batch_code, total_allocation, reserved_count, full_price_usd, deposit_usd, ship_window
) values
  ('FORGE-01', 'FORGE 01: Wide-Floor Jollof Dutch Oven (7.5 qt)', 'Batch #001', 500, 318, 185, 45, 'Ships Q2 2027'),
  ('FORGE-02', 'FORGE 02: Kpando Ribbed Asanka & Tapoli Vessel', 'Batch #001', 300, 204, 68, 20, 'Ships Q2 2027'),
  ('FORGE-03', 'FORGE 03: Two-Zone Fire & Whole-Fish Grill Kit', 'Batch #001', 250, 162, 94, 25, 'Ships Q2 2027'),
  ('FORGE-04', 'FORGE 04: Banku Ta Hardwood Paddle & Crisp-Fry Rack', 'Batch #001', 400, 241, 46, 15, 'Ships Q2 2027'),
  ('FORGE-05', 'FORGE 05: Volta Damascus Chef Knife (8 in)', 'Batch #001', 350, 211, 148, 35, 'Ships Q2 2027'),
  ('FORGE-06', 'FORGE 06: End-Grain Iroko & Walnut Cutting Board', 'Batch #001', 300, 176, 128, 30, 'Ships Q2 2027'),
  ('FORGE-SUITE', 'FORGE COMPLETE: Founding Chef 6-Piece Suite', 'Founder #001', 100, 64, 569, 135, 'Priority Q2 2027')
on conflict (sku) do update set
  name = excluded.name,
  full_price_usd = excluded.full_price_usd,
  deposit_usd = excluded.deposit_usd,
  ship_window = excluded.ship_window,
  updated_at = now();

insert into public.qr_batches (
  code, product_id, recipe_id, default_guests, origin_trace, packed_at_hub, fresh_date, heat_profile
) values
  ('VD-JLF-2604', 'KIT-JOLLOF', 'VD-009', 6, 'Volta shallots, plum tomato reduction & aged Golden Sella basmati', 'Pantry-stable sealed pouch · Ready for 45-min cook', 'Best through Aug 2027', 'House Medium Scotch Bonnet'),
  ('VD-WKY-2611', 'KIT-WAAKYE', 'VD-010', 6, 'Northern Ghana sun-dried sorghum leaves, black-eyed peas & roasted cassava gari', 'Pantry-ready box · Ready for 50-min cook', 'Best through Nov 2027', 'House Medium + Mahogany Shito jar'),
  ('VD-CHX-2619', 'KIT-CHICHINGA', 'VD-031', 8, 'Tamale roasted groundnut suya crust, smoked hwentia & ruby hibiscus concentrate', 'Fire kit sealed · Ready for 30-min live grill', 'Best through Jun 2027', 'Smoky Peanut-Ginger Medium'),
  ('VD-BNK-2608', 'KIT-BANKU', 'VD-015', 4, 'House-blended 2:1 fermented corn-cassava flour & coastal kpakpo herb paste', 'Pantry-ready box · Saves 3 days of fermentation', 'Best through Sep 2027', 'Coastal Aromatic Mild-Medium'),
  ('VD-RDR-2614', 'KIT-REDRED', 'VD-012', 6, 'Single-origin Volta Zomi red palm oil, quick-cook cowpeas & toasted gari', '100% plant-based · Ready for 35-min cook', 'Best through Oct 2027', 'Warm Savory Mild'),
  ('VD-SUP-2622', 'KIT-SOUPS', 'VD-022', 6, 'Single-origin Ghanaian palm nut cream, stone-milled roasted groundnut paste & whole prekese pods', 'Double-pot pantry box · No palm fruit pounding needed', 'Best through Dec 2027', 'Rich Aromatic Mild + Scotch Bonnet Sachet')
on conflict (code) do update set
  product_id = excluded.product_id,
  recipe_id = excluded.recipe_id,
  default_guests = excluded.default_guests,
  origin_trace = excluded.origin_trace,
  packed_at_hub = excluded.packed_at_hub,
  fresh_date = excluded.fresh_date,
  heat_profile = excluded.heat_profile;

insert into public.partner_dispatch (
  id, event_name, hub_id, city, partner_name, guests, playbook_title, event_date_label,
  stage, order_total_usd, bulk_supply_revenue_usd, platform_fee_usd, partner_payout_usd
) values
  ('ORD-AU-904', 'Bondi Sunset 24-Guest Jollof & Fire Table', 'au', 'Sydney', 'Harbour Hearth Ghanaian Kitchen', 24, 'Casual Ghana Cookout', 'Sat 6:00 PM AEST', 'Bulk kit shipped', 912, 264, 109, 539),
  ('ORD-UK-418', 'Shoreditch Studio 35-Guest Waakye Lunch', 'uk', 'London', 'Thames Gold Kitchen Collective', 35, 'Big Waakye Weekend', 'Sun 1:00 PM BST', 'Prep in progress', 1120, 315, 134, 671),
  ('ORD-US-772', 'Bethesda Backyard 20-Guest Chichinga Night', 'us', 'Washington DC', 'Potomac Spice & Fire Partners', 20, 'Casual Ghana Cookout', 'Sat 5:30 PM EDT', 'Temp check verified', 760, 210, 91, 459),
  ('ORD-CA-231', 'Toronto 30-Guest Sunday Palm-Nut Feast', 'ca', 'Toronto', 'Lakefront Ewe & Akan Kitchen', 30, 'Sunday Soup & Fufu Table', 'Sun 4:00 PM EDT', 'Dispatched', 1080, 300, 130, 650)
on conflict (id) do nothing;
