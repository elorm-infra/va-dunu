# Forge retirement

Forge cookware is no longer a Va Dunu product. This change removes the shop
collection, discovery surfaces and product details. Old website detail links
go to standard recovery. The Expo shop keeps the legacy tab URL for meal kits
and pantry items; cookware details show a retired destination. Kit lid scanning
and the independent equipment guide remain available as before.

Both legacy preorder API paths return no-store 410 without reading a payload
or touching storage. Forge never had an enabled public checkout in this app.
The isolated synthetic order rehearsal is not an application route. Database
records, migrations, source concepts and last known storefront remain
recoverable; no database migration or saved-bookmark deletion is performed.
Old cookware rows in a local web cart are excluded from active bag totals
without rewriting the stored rows.

Rollback reference for historical source: main at
`a247ed9b49c827cc4f2b7df8f90cfe58a052f4ae`. Do not restore public preorder or
checkout behavior as part of ordinary web rollback. No production settings,
provider accounts, or commercial records are changed by this pull request.
