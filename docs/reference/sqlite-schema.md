# SQLite: схема из исходников

Статический справочник CREATE/ALTER/INDEX/TRIGGER из собственных Python-файлов. Динамические имена и f-строки показаны как шаблоны. Наличие DDL в совместимой ветке не означает, что она исполняется в текущем режиме. [Как работает хранение](../language/sqlite.md).

## caldav_events.py

[schema](python/caldav_events.md#symbol-schema)

```sql
CREATE TABLE IF NOT EXISTS calendar_dav_objects (
        event_id TEXT PRIMARY KEY REFERENCES calendar_events(id), name TEXT NOT NULL UNIQUE,
        uid TEXT NOT NULL UNIQUE, original_date TEXT NOT NULL, original_period TEXT NOT NULL,
        icalendar TEXT NOT NULL)
```

## calendar_events.py

[schema](python/calendar_events.md#symbol-schema)

```sql
ALTER TABLE calendar_events ADD COLUMN color TEXT NOT NULL DEFAULT 'gray'
```

[schema](python/calendar_events.md#symbol-schema)

```sql
ALTER TABLE calendar_events ADD COLUMN comment TEXT NOT NULL DEFAULT ''
```

[schema](python/calendar_events.md#symbol-schema)

```sql
ALTER TABLE calendar_events ADD COLUMN is_completed INTEGER NOT NULL DEFAULT 0
```

[schema](python/calendar_events.md#symbol-schema)

```sql
ALTER TABLE calendar_events ADD COLUMN is_important INTEGER NOT NULL DEFAULT 0
```

[schema](python/calendar_events.md#symbol-schema)

```sql
ALTER TABLE calendar_events ADD COLUMN is_inactive INTEGER NOT NULL DEFAULT 0
```

[schema](python/calendar_events.md#symbol-schema)

```sql
ALTER TABLE calendar_events ADD COLUMN is_trip INTEGER NOT NULL DEFAULT 0
```

[schema](python/calendar_events.md#symbol-schema)

```sql
CREATE TABLE IF NOT EXISTS calendar_events (
        id TEXT PRIMARY KEY, version INTEGER NOT NULL, period TEXT NOT NULL,
        date TEXT NOT NULL, text TEXT NOT NULL, revision INTEGER NOT NULL,
        created REAL NOT NULL, updated REAL NOT NULL, deleted INTEGER NOT NULL DEFAULT 0,
        color TEXT NOT NULL DEFAULT 'gray', is_inactive INTEGER NOT NULL DEFAULT 0,
        is_completed INTEGER NOT NULL DEFAULT 0, is_trip INTEGER NOT NULL DEFAULT 0,
        comment TEXT NOT NULL DEFAULT '', is_important INTEGER NOT NULL DEFAULT 0)
```

## calendar_stickers.py

[schema](python/calendar_stickers.md#symbol-schema)

```sql
CREATE TABLE IF NOT EXISTS calendar_stickers (
        id TEXT PRIMARY KEY, version INTEGER NOT NULL, revision INTEGER NOT NULL,
        week TEXT NOT NULL, x INTEGER NOT NULL, y INTEGER NOT NULL, text TEXT NOT NULL,
        deleted INTEGER NOT NULL DEFAULT 0, updated REAL NOT NULL)
```

## client_activity.py

[ClientActivity.schema](python/client_activity.md#symbol-ClientActivity.schema)

```sql
-- Динамический шаблон
CREATE TABLE IF NOT EXISTS {cls.table} (
            path TEXT PRIMARY KEY, inactive INTEGER NOT NULL, revision INTEGER NOT NULL,
            exported_revision INTEGER NOT NULL, file_value TEXT NOT NULL, sync_error TEXT NOT NULL DEFAULT '')
```

## event_folder_undo.py

[schema](python/event_folder_undo.md#symbol-schema)

```sql
ALTER TABLE event_renames ADD COLUMN paths_applied INTEGER NOT NULL DEFAULT 0
```

[schema](python/event_folder_undo.md#symbol-schema)

```sql
CREATE TABLE IF NOT EXISTS event_renames (session TEXT PRIMARY KEY,state TEXT NOT NULL,mappings TEXT NOT NULL,paths_applied INTEGER NOT NULL DEFAULT 0)
```

## event_trash.py

[remove](python/event_trash.md#symbol-remove)

```sql
CREATE TABLE IF NOT EXISTS folder_renames (session TEXT PRIMARY KEY,state TEXT NOT NULL,mappings TEXT NOT NULL,paths_applied INTEGER NOT NULL)
```

## folder_notes.py

[schema](python/folder_notes.md#symbol-schema)

```sql
CREATE TABLE IF NOT EXISTS folder_notes (
        path TEXT PRIMARY KEY, id TEXT NOT NULL UNIQUE, parent_order TEXT NOT NULL,
        document TEXT NOT NULL, revision INTEGER NOT NULL, exported_revision INTEGER NOT NULL,
        file_revision TEXT NOT NULL, updated REAL NOT NULL, sync_error TEXT NOT NULL DEFAULT '')
```

## folder_rename.py

[relocate](python/folder_rename.md#symbol-relocate)

```sql
CREATE TABLE IF NOT EXISTS folder_renames (session TEXT PRIMARY KEY,state TEXT NOT NULL,mappings TEXT NOT NULL,paths_applied INTEGER NOT NULL)
```

## invoice_documents.py

[schema](python/invoice_documents.md#symbol-schema)

```sql
ALTER TABLE invoice_documents ADD COLUMN
```

[schema](python/invoice_documents.md#symbol-schema)

```sql
CREATE INDEX IF NOT EXISTS invoice_documents_invoice ON invoice_documents(invoice_id)
```

[schema](python/invoice_documents.md#symbol-schema)

```sql
CREATE TABLE IF NOT EXISTS invoice_documents (
        id TEXT PRIMARY KEY, invoice_id TEXT NOT NULL, version INTEGER NOT NULL,
        name TEXT NOT NULL, mime TEXT NOT NULL, size INTEGER NOT NULL,
        sha256 TEXT NOT NULL, content BLOB NOT NULL, created REAL NOT NULL,
        filename TEXT NOT NULL DEFAULT '', exported INTEGER NOT NULL DEFAULT 0,
        sync_error TEXT NOT NULL DEFAULT '')
```

## invoice_preferences.py

[history](python/invoice_preferences.md#symbol-history)

```sql
CREATE TABLE IF NOT EXISTS invoice_settings_history (
        key TEXT NOT NULL, revision INTEGER NOT NULL, value TEXT NOT NULL, saved REAL NOT NULL,
        PRIMARY KEY(key,revision))
```

## invoices.py

[InvoiceStore.connect](python/invoices.md#symbol-InvoiceStore.connect)

```sql
CREATE TABLE IF NOT EXISTS invoice_history (id TEXT, revision INTEGER, data TEXT NOT NULL, saved REAL NOT NULL, PRIMARY KEY(id,revision))
```

[InvoiceStore.connect](python/invoices.md#symbol-InvoiceStore.connect)

```sql
CREATE TABLE IF NOT EXISTS invoice_pdf_history (
                id TEXT NOT NULL, revision INTEGER NOT NULL, digest TEXT NOT NULL, pdf BLOB NOT NULL,
                PRIMARY KEY(id,revision))
```

[InvoiceStore.connect](python/invoices.md#symbol-InvoiceStore.connect)

```sql
CREATE TABLE IF NOT EXISTS invoice_seller_images (digest TEXT PRIMARY KEY, png BLOB NOT NULL)
```

[InvoiceStore.connect](python/invoices.md#symbol-InvoiceStore.connect)

```sql
CREATE TABLE IF NOT EXISTS invoice_sequences (year INTEGER PRIMARY KEY, value INTEGER NOT NULL)
```

[InvoiceStore.connect](python/invoices.md#symbol-InvoiceStore.connect)

```sql
CREATE TABLE IF NOT EXISTS invoice_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)
```

[InvoiceStore.connect](python/invoices.md#symbol-InvoiceStore.connect)

```sql
CREATE TABLE IF NOT EXISTS invoices (
                id TEXT PRIMARY KEY, path TEXT NOT NULL, year INTEGER NOT NULL, number TEXT NOT NULL,
                revision INTEGER NOT NULL, state TEXT NOT NULL, data TEXT NOT NULL, pdf BLOB,
                filename TEXT NOT NULL DEFAULT '', exported INTEGER NOT NULL DEFAULT 0,
                sync_error TEXT NOT NULL DEFAULT '', created REAL NOT NULL, updated REAL NOT NULL,
                UNIQUE(year,number))
```

## local_metadata.py

[audit](python/local_metadata.md#symbol-audit)

```sql
-- Динамический шаблон
CREATE TRIGGER IF NOT EXISTS metadata_audit_{table}_{event}
            BEFORE {event} ON {table} BEGIN
            INSERT INTO metadata_history(entity,identity,data,saved)
            VALUES ('{table}',OLD.{identity},{payload},strftime('%s','now')); END
```

[schema](python/local_metadata.md#symbol-schema)

```sql
CREATE TABLE IF NOT EXISTS legacy_documents (
        path TEXT NOT NULL,digest TEXT NOT NULL,body BLOB NOT NULL,saved REAL NOT NULL,PRIMARY KEY(path,digest))
```

[schema](python/local_metadata.md#symbol-schema)

```sql
CREATE TABLE IF NOT EXISTS metadata_file_moves (
        session TEXT NOT NULL,source TEXT NOT NULL,destination TEXT NOT NULL,state TEXT NOT NULL,
        PRIMARY KEY(session,source))
```

[schema](python/local_metadata.md#symbol-schema)

```sql
CREATE TABLE IF NOT EXISTS metadata_history (
        seq INTEGER PRIMARY KEY,entity TEXT NOT NULL,identity TEXT NOT NULL,data TEXT NOT NULL,saved REAL NOT NULL)
```

[schema](python/local_metadata.md#symbol-schema)

```sql
CREATE TABLE IF NOT EXISTS metadata_imports (
        kind TEXT NOT NULL,path TEXT NOT NULL,error TEXT NOT NULL,attempted REAL NOT NULL,PRIMARY KEY(kind,path))
```

[schema](python/local_metadata.md#symbol-schema)

```sql
CREATE TABLE IF NOT EXISTS metadata_publications (
        id TEXT PRIMARY KEY,source TEXT NOT NULL,revision TEXT NOT NULL,path TEXT NOT NULL,body BLOB NOT NULL,
        published INTEGER NOT NULL DEFAULT 0,error TEXT NOT NULL DEFAULT '',UNIQUE(source,revision))
```

[schema](python/local_metadata.md#symbol-schema)

```sql
CREATE TABLE IF NOT EXISTS metadata_records (
        id TEXT NOT NULL UNIQUE,kind TEXT NOT NULL,path TEXT NOT NULL,data TEXT NOT NULL,
        revision INTEGER NOT NULL,updated REAL NOT NULL,PRIMARY KEY(kind,path))
```

[schema](python/local_metadata.md#symbol-schema)

```sql
CREATE TABLE IF NOT EXISTS metadata_settings (key TEXT PRIMARY KEY,value TEXT NOT NULL)
```

## mobile_sync.py

[MobileBridge.__init__](python/mobile_sync.md#symbol-MobileBridge.__init__)

```sql
CREATE TABLE IF NOT EXISTS mobile_files (
                order_id TEXT PRIMARY KEY, scanned REAL NOT NULL, items TEXT NOT NULL)
```

[MobileBridge.__init__](python/mobile_sync.md#symbol-MobileBridge.__init__)

```sql
CREATE TABLE IF NOT EXISTS mobile_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)
```

[MobileBridge.__init__](python/mobile_sync.md#symbol-MobileBridge.__init__)

```sql
CREATE TABLE IF NOT EXISTS mobile_operations (
                id TEXT PRIMARY KEY, digest TEXT NOT NULL, payload TEXT NOT NULL,
                status TEXT NOT NULL, result TEXT NOT NULL, prepared TEXT NOT NULL DEFAULT '{}')
```

[MobileBridge.__init__](python/mobile_sync.md#symbol-MobileBridge.__init__)

```sql
CREATE TABLE IF NOT EXISTS mobile_tasks (
                order_id TEXT PRIMARY KEY, items TEXT NOT NULL)
```

## money_budget.py

[schema](python/money_budget.md#symbol-schema)

```sql
ALTER TABLE money_budget ADD COLUMN category TEXT NOT NULL DEFAULT 'plan' CHECK (category IN ('plan', 'regular'))
```

[schema](python/money_budget.md#symbol-schema)

```sql
ALTER TABLE money_budget ADD COLUMN completed_dates TEXT NOT NULL DEFAULT '[]'
```

[schema](python/money_budget.md#symbol-schema)

```sql
ALTER TABLE money_budget ADD COLUMN credit_id TEXT NOT NULL DEFAULT ''
```

[schema](python/money_budget.md#symbol-schema)

```sql
ALTER TABLE money_budget ADD COLUMN occurrence_overrides TEXT NOT NULL DEFAULT '{}'
```

[schema](python/money_budget.md#symbol-schema)

```sql
ALTER TABLE money_budget ADD COLUMN payment_date TEXT NOT NULL DEFAULT ''
```

[schema](python/money_budget.md#symbol-schema)

```sql
ALTER TABLE money_budget ADD COLUMN repeat TEXT NOT NULL DEFAULT '' CHECK (repeat IN ('', 'monthly'))
```

[schema](python/money_budget.md#symbol-schema)

```sql
ALTER TABLE money_budget ADD COLUMN scenario TEXT NOT NULL DEFAULT ''
                       CHECK (scenario IN ('', 'pessimistic', 'optimistic'))
```

[schema](python/money_budget.md#symbol-schema)

```sql
CREATE TABLE IF NOT EXISTS money_budget (
        id TEXT PRIMARY KEY, revision INTEGER NOT NULL, month TEXT NOT NULL,
        title TEXT NOT NULL, amount INTEGER NOT NULL, deleted INTEGER NOT NULL DEFAULT 0,
        created REAL NOT NULL, updated REAL NOT NULL,
        category TEXT NOT NULL DEFAULT 'plan' CHECK (category IN ('plan', 'regular')),
        payment_date TEXT NOT NULL DEFAULT '', repeat TEXT NOT NULL DEFAULT '' CHECK (repeat IN ('', 'monthly')),
        completed_dates TEXT NOT NULL DEFAULT '[]', occurrence_overrides TEXT NOT NULL DEFAULT '{}',
        credit_id TEXT NOT NULL DEFAULT '',
        scenario TEXT NOT NULL DEFAULT '' CHECK (scenario IN ('', 'pessimistic', 'optimistic')))
```

## money_credits.py

[schema](python/money_credits.md#symbol-schema)

```sql
CREATE TABLE IF NOT EXISTS money_credits (
        id TEXT PRIMARY KEY, revision INTEGER NOT NULL,
        title TEXT NOT NULL, kind TEXT NOT NULL CHECK (kind IN ('loan', 'card')),
        balance INTEGER NOT NULL CHECK (balance >= 0),
        deleted INTEGER NOT NULL DEFAULT 0 CHECK (deleted IN (0, 1)),
        detached_payments TEXT NOT NULL DEFAULT '[]',
        created REAL NOT NULL, updated REAL NOT NULL)
```

## object_years.py

[group](python/object_years.md#symbol-group)

```sql
CREATE TABLE IF NOT EXISTS folder_renames (session TEXT PRIMARY KEY,state TEXT NOT NULL,mappings TEXT NOT NULL,paths_applied INTEGER NOT NULL)
```

## order_todos.py

[OrderTodos.refresh](python/order_todos.md#symbol-OrderTodos.refresh)

```sql
CREATE TABLE IF NOT EXISTS todo_catalog (path TEXT PRIMARY KEY, checked REAL, error TEXT NOT NULL)
```

[OrderTodos.refresh](python/order_todos.md#symbol-OrderTodos.refresh)

```sql
CREATE TABLE IF NOT EXISTS todo_missing_folders (path TEXT PRIMARY KEY, order_path TEXT NOT NULL, checked REAL NOT NULL)
```

## orders.py

[OrderStore.connect](python/orders.md#symbol-OrderStore.connect)

```sql
ALTER TABLE orders ADD COLUMN export_format INTEGER NOT NULL DEFAULT 0
```

[OrderStore.connect](python/orders.md#symbol-OrderStore.connect)

```sql
ALTER TABLE orders ADD COLUMN extra_blocks TEXT NOT NULL DEFAULT '{}'
```

[OrderStore.connect](python/orders.md#symbol-OrderStore.connect)

```sql
ALTER TABLE orders ADD COLUMN financial_status TEXT NOT NULL DEFAULT 'unspecified'
```

[OrderStore.connect](python/orders.md#symbol-OrderStore.connect)

```sql
ALTER TABLE orders ADD COLUMN registered INTEGER NOT NULL DEFAULT 1
```

[OrderStore.connect](python/orders.md#symbol-OrderStore.connect)

```sql
CREATE TABLE IF NOT EXISTS orders (
                path TEXT PRIMARY KEY, id TEXT NOT NULL UNIQUE, title TEXT NOT NULL,
                status TEXT NOT NULL, note TEXT NOT NULL, amount INTEGER, costs INTEGER,
                paid INTEGER, revision INTEGER NOT NULL, exported_revision INTEGER NOT NULL DEFAULT 0,
                updated REAL NOT NULL, sync_error TEXT NOT NULL DEFAULT '')
```

## reconciliations.py

[schema](python/reconciliations.md#symbol-schema)

```sql
CREATE TABLE IF NOT EXISTS reconciliation_invoices (
        id TEXT PRIMARY KEY,reconciliation_id TEXT NOT NULL,revision INTEGER NOT NULL,updated REAL NOT NULL)
```

[schema](python/reconciliations.md#symbol-schema)

```sql
CREATE TABLE IF NOT EXISTS reconciliations (
        path TEXT PRIMARY KEY,id TEXT NOT NULL UNIQUE,data TEXT NOT NULL,
        revision INTEGER NOT NULL,updated REAL NOT NULL)
```

## scripts/archive_order_duplicate.py

[archive](python/scripts-archive_order_duplicate.md#symbol-archive)

```sql
CREATE TABLE IF NOT EXISTS order_duplicate_archive (
            id TEXT PRIMARY KEY, canonical_id TEXT NOT NULL, record TEXT NOT NULL,
            journal TEXT NOT NULL, archived REAL NOT NULL, state TEXT NOT NULL)
```

## thumbnail_cache.py

[ThumbnailCache.__init__](python/thumbnail_cache.md#symbol-ThumbnailCache.__init__)

```sql
CREATE TABLE IF NOT EXISTS thumbnails (
                    path TEXT PRIMARY KEY, signature TEXT NOT NULL, modified REAL NOT NULL,
                    state TEXT NOT NULL DEFAULT 'pending', image BLOB, mime TEXT,
                    priority REAL NOT NULL DEFAULT 0, seen REAL NOT NULL,
                    attempts INTEGER NOT NULL DEFAULT 0, retry_at REAL NOT NULL DEFAULT 0,
                    error TEXT NOT NULL DEFAULT '', updated REAL NOT NULL DEFAULT 0
                );
                CREATE INDEX IF NOT EXISTS thumbnail_queue ON thumbnails(state, retry_at, priority, modified);
                CREATE TABLE IF NOT EXISTS worker_status (key TEXT PRIMARY KEY, value TEXT NOT NULL);
```

## yearly_plan.py

[schema](python/yearly_plan.md#symbol-schema)

```sql
CREATE INDEX IF NOT EXISTS yearly_plan_period ON yearly_plan(year,deleted,month,created,id)
```

[schema](python/yearly_plan.md#symbol-schema)

```sql
CREATE TABLE IF NOT EXISTS yearly_plan (
        id TEXT PRIMARY KEY, revision INTEGER NOT NULL, year INTEGER NOT NULL, month INTEGER NOT NULL,
        title TEXT NOT NULL, goal_id TEXT REFERENCES yearly_plan(id), completed INTEGER NOT NULL,
        deleted INTEGER NOT NULL, created REAL NOT NULL, updated REAL NOT NULL)
```
