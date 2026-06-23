-- =====================================================================
--  InfoSec Dashboard — SQL Server schema
--  Run once against your SQL Server instance (sqlcmd, SSMS, or Azure Data Studio):
--     sqlcmd -S <server> -U <user> -P <password> -i schema.sql
-- =====================================================================

IF DB_ID('infosec') IS NULL
    CREATE DATABASE infosec;
GO

USE infosec;
GO

-- ---------------------------------------------------------------------
-- findings: one row per vulnerability / alert across every module.
-- id is a human-friendly VLN-#### derived from an identity column.
-- TAT / due dates are also recomputed live by the app from the SOP matrix;
-- they are stored here too for SQL-side reporting and queries.
-- ---------------------------------------------------------------------
IF OBJECT_ID('dbo.findings', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.findings (
        ref            INT IDENTITY(1000,1) NOT NULL,
        id             AS ('VLN-' + CAST(ref AS NVARCHAR(12))) PERSISTED,
        title          NVARCHAR(400)  NOT NULL,
        module         NVARCHAR(40)   NOT NULL,   -- VAPT | Code Review | DAM | DLP | GRC | TPRM
        source         NVARCHAR(120)  NULL,        -- scanner / tool / "Manual"
        severity       NVARCHAR(20)   NOT NULL,    -- Critical | High | Medium | Low | Info
        app            NVARCHAR(200)  NULL,        -- application name
        environment    NVARCHAR(20)   NULL,        -- DMZ | MZ | Internal | Cloud
        asset          NVARCHAR(200)  NULL,        -- host / server / endpoint
        owner          NVARCHAR(120)  NULL,
        status         NVARCHAR(40)   NOT NULL CONSTRAINT DF_findings_status DEFAULT 'Open',
        category       NVARCHAR(40)   NULL,        -- public_app | private_app | va_server | network | NULL
        comp_controls  BIT            NOT NULL CONSTRAINT DF_findings_cc DEFAULT 0,
        cvss           NVARCHAR(10)   NULL,
        tat_days       INT            NULL,
        discovered_at  DATETIME2      NOT NULL CONSTRAINT DF_findings_disc DEFAULT SYSUTCDATETIME(),
        due_at         DATETIME2      NULL,
        closed_at      DATETIME2      NULL,
        created_at     DATETIME2      NOT NULL CONSTRAINT DF_findings_created DEFAULT SYSUTCDATETIME(),
        updated_at     DATETIME2      NOT NULL CONSTRAINT DF_findings_updated DEFAULT SYSUTCDATETIME(),
        CONSTRAINT PK_findings PRIMARY KEY (id)
    );

    CREATE INDEX IX_findings_status   ON dbo.findings(status);
    CREATE INDEX IX_findings_severity ON dbo.findings(severity);
    CREATE INDEX IX_findings_module   ON dbo.findings(module);
    CREATE INDEX IX_findings_due      ON dbo.findings(due_at);
    CREATE INDEX IX_findings_app      ON dbo.findings(app);
END
GO

-- Per-finding activity / audit trail (status changes, comments, imports).
IF OBJECT_ID('dbo.finding_activity', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.finding_activity (
        id          BIGINT IDENTITY(1,1) PRIMARY KEY,
        finding_id  NVARCHAR(20)  NOT NULL,
        type        NVARCHAR(40)  NOT NULL,   -- imported | assigned | status | comment
        note        NVARCHAR(1000) NULL,
        actor       NVARCHAR(120) NULL,
        created_at  DATETIME2     NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE INDEX IX_activity_finding ON dbo.finding_activity(finding_id);
END
GO

-- One row per scanner-report import.
IF OBJECT_ID('dbo.ingest_batches', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.ingest_batches (
        id            BIGINT IDENTITY(1,1) PRIMARY KEY,
        source_label  NVARCHAR(200) NULL,
        category      NVARCHAR(40)  NULL,
        comp_controls BIT           NULL,
        [count]       INT           NOT NULL DEFAULT 0,
        uploaded_by   NVARCHAR(120) NULL,
        created_at    DATETIME2     NOT NULL DEFAULT SYSUTCDATETIME()
    );
END
GO

-- Cache of users seen via CyberArk SSO (for last-login reporting).
IF OBJECT_ID('dbo.app_users', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.app_users (
        email      NVARCHAR(200) PRIMARY KEY,
        name       NVARCHAR(200) NULL,
        role       NVARCHAR(40)  NULL,
        last_login DATETIME2     NULL
    );
END
GO
