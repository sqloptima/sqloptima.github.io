/*
================================================================================
  Data Days · Exam DP-800 · Live Demo
  Native T-SQL Regular Expressions (SQL Server 2025 / Azure SQL / Fabric SQL DB)

  Audience : College students & freshers
  Goal     : See OLD way (LIKE / PATINDEX / string tricks)
             vs NEW way (REGEXP_* functions)

  HOW TO RUN
  ----------
  1. Connect to SQL Server 2025, Azure SQL, or Fabric SQL DB
  2. Highlight one section at a time (from -- ==== to next -- ====)
  3. Press F5 / Execute
  4. Talk through the result before moving on

  NEED COMPAT 170 for: REGEXP_LIKE, REGEXP_MATCHES, REGEXP_SPLIT_TO_TABLE

  GOTCHA: the flags argument (i/c/m/s) MUST be varchar/char.
           Use 'i'  —  N'i' throws Msg 8116 (nvarchar invalid for flags).
================================================================================
*/

/* ============================================================================
   0) SETUP — database + sample data
   ============================================================================ */
SET NOCOUNT ON;

IF DB_ID(N'RegexDemo') IS NULL
BEGIN
    CREATE DATABASE RegexDemo;
END;
GO

USE RegexDemo;
GO

-- Golden rule for the exam / live demo
ALTER DATABASE RegexDemo SET COMPATIBILITY_LEVEL = 170;
GO

SELECT name, compatibility_level
FROM sys.databases
WHERE name = N'RegexDemo';
-- Expect: 170
GO

IF OBJECT_ID(N'dbo.DemoWords', N'U') IS NOT NULL DROP TABLE dbo.DemoWords;
IF OBJECT_ID(N'dbo.DemoNotes', N'U') IS NOT NULL DROP TABLE dbo.DemoNotes;
IF OBJECT_ID(N'dbo.DemoProducts', N'U') IS NOT NULL DROP TABLE dbo.DemoProducts;
GO

CREATE TABLE dbo.DemoWords
(
    WordId INT IDENTITY(1,1) PRIMARY KEY,
    Word   NVARCHAR(50) NOT NULL
);

CREATE TABLE dbo.DemoNotes
(
    NoteId INT IDENTITY(1,1) PRIMARY KEY,
    Note   NVARCHAR(200) NOT NULL
);

CREATE TABLE dbo.DemoProducts
(
    ProductId INT IDENTITY(1,1) PRIMARY KEY,
    Code      NVARCHAR(20) NOT NULL,
    Tags      NVARCHAR(100) NOT NULL
);
GO

INSERT INTO dbo.DemoWords (Word) VALUES
(N'A'), (N'atomic'), (N'banana'), (N'box'),
(N'grimby'), (N'mafia'), (N'Volvo.740'),
(N'pasta'), (N'tableware'), (N'super8');

INSERT INTO dbo.DemoNotes (Note) VALUES
(N'Ticket for ORD-9042 is urgent'),
(N'Please call (555) 123-4567 today'),
(N'Customer SSN 123-45-6789 on file'),
(N'Errors: 404, 500, 503 overnight'),
(N'Love #SQL and #DP800 learning!'),
(N'the   quick    brown   fox');   -- messy spaces

INSERT INTO dbo.DemoProducts (Code, Tags) VALUES
(N'AB1234', N'SQL, Python; AI | RAG'),
(N'XY9999', N'data|ml, cloud'),
(N'A123',   N'bad-code'),          -- invalid: only 1 letter
(N'ZZ12',   N'too-short');         -- invalid: only 2 digits
GO

SELECT N'Setup complete' AS Status;
SELECT * FROM dbo.DemoWords;
SELECT * FROM dbo.DemoNotes;
SELECT * FROM dbo.DemoProducts;
GO


/* ============================================================================
   1) REGEXP_LIKE — "Does it match?"
      OLD: LIKE needs % wildcards and describes the WHOLE string
      NEW: REGEXP_LIKE matches ANYWHERE (unless you add ^ and $)
   ============================================================================ */

PRINT '======= 1) REGEXP_LIKE =======';

-- OLD way: find words that contain letter 'a' (case depends on collation)
SELECT Word, N'OLD LIKE' AS Method
FROM dbo.DemoWords
WHERE Word LIKE N'%a%';

-- NEW way: same idea with regex (default = case-SENSITIVE)
SELECT Word, N'NEW REGEXP (case-sensitive)' AS Method
FROM dbo.DemoWords
WHERE REGEXP_LIKE(Word, N'a');
-- Notice: capital 'A' alone may NOT match (regex ignores CI collation)

-- NEW way + flag 'i' = ignore case (student-friendly)
SELECT Word, N'NEW REGEXP + i flag' AS Method
FROM dbo.DemoWords
WHERE REGEXP_LIKE(Word, N'a', 'i');   -- flags MUST be varchar/char, not nvarchar (N'i' fails!)

-- Exact product code: 2 letters + 4 digits
-- OLD way (awkward / incomplete with LIKE)
SELECT Code, N'OLD LIKE (weak)' AS Method
FROM dbo.DemoProducts
WHERE Code LIKE N'[A-Z][A-Z][0-9][0-9][0-9][0-9]';
-- Problem: LIKE has no {2} / {4} quantifiers

-- NEW way (exact + anchors)
SELECT Code, N'NEW REGEXP_LIKE' AS Method
FROM dbo.DemoProducts
WHERE REGEXP_LIKE(Code, N'^[A-Za-z]{2}\d{4}$');

-- Tip: REGEXP_LIKE is boolean — wrap if you need 1/0 in SELECT
SELECT
    Code,
    IIF(REGEXP_LIKE(Code, N'^[A-Za-z]{2}\d{4}$'), 1, 0) AS IsValidCode
FROM dbo.DemoProducts;
GO


/* ============================================================================
   2) REGEXP_SUBSTR — "Pull the match out"
      OLD: CHARINDEX + SUBSTRING gymnastics
      NEW: one function call
   ============================================================================ */

PRINT '======= 2) REGEXP_SUBSTR =======';

-- OLD way: extract ORD-#### from a note
SELECT
    Note,
    SUBSTRING(
        Note,
        CHARINDEX(N'ORD-', Note),
        8
    ) AS OrderId_OLD
FROM dbo.DemoNotes
WHERE CHARINDEX(N'ORD-', Note) > 0;
-- Fragile: breaks if the ID length changes

-- NEW way
SELECT
    Note,
    REGEXP_SUBSTR(Note, N'ORD-\d+') AS OrderId_NEW
FROM dbo.DemoNotes
WHERE REGEXP_LIKE(Note, N'ORD-\d+');
GO


/* ============================================================================
   3) REGEXP_REPLACE — "Swap or strip text"
      Classic win: collapse messy spaces
      Also great for PII masking before AI / RAG
   ============================================================================ */

PRINT '======= 3) REGEXP_REPLACE =======';

-- OLD way: collapse multiple spaces (painful — often needs a loop / recursive CTE)
DECLARE @messy NVARCHAR(100) = N'the   quick    brown   fox';
-- Toy "loop" demo (do NOT use in production):
WHILE CHARINDEX(N'  ', @messy) > 0
    SET @messy = REPLACE(@messy, N'  ', N' ');
SELECT @messy AS CollapsedSpaces_OLD;

-- NEW way: one line (Erland's favorite demo)
SELECT
    Note,
    REGEXP_REPLACE(Note, N' +', N' ') AS CollapsedSpaces_NEW
FROM dbo.DemoNotes
WHERE Note LIKE N'%  %';   -- only the messy-space row

-- Strip non-digits from a phone number
-- OLD: many REPLACEs
SELECT
    Note,
    REPLACE(REPLACE(REPLACE(REPLACE(Note, N'(', N''), N')', N''), N'-', N''), N' ', N'') AS Digits_OLD
FROM dbo.DemoNotes
WHERE Note LIKE N'%(555)%';

-- NEW: remove every non-digit in one shot (empty replacement = delete)
SELECT
    Note,
    REGEXP_REPLACE(Note, N'\D', N'') AS Digits_NEW
FROM dbo.DemoNotes
WHERE REGEXP_LIKE(Note, N'\(\d{3}\)');

-- Mask SSN — keep last 4 only (capture group \1 in the replacement)
SELECT
    Note,
    REGEXP_REPLACE(Note, N'\d{3}-\d{2}-(\d{4})', N'XXX-XX-\1') AS MaskedSSN_NEW
FROM dbo.DemoNotes
WHERE REGEXP_LIKE(Note, N'\d{3}-\d{2}-\d{4}');
GO


/* ============================================================================
   4) REGEXP_COUNT — "How many?"
      OLD: LEN - LEN(REPLACE(...)) tricks
      NEW: clear intent
   ============================================================================ */

PRINT '======= 4) REGEXP_COUNT =======';

-- OLD way: count digit-groups is messy; here's a letter-count trick
SELECT
    Word,
    LEN(Word) - LEN(REPLACE(LOWER(Word), N'a', N'')) AS CountLetterA_OLD
FROM dbo.DemoWords;

-- NEW way: count letter 'a' (case-insensitive)
SELECT
    Word,
    REGEXP_COUNT(Word, N'a', 1, 'i') AS CountLetterA_NEW  -- flags = varchar 'i', not N'i'
FROM dbo.DemoWords;

-- Count HTTP status codes in a log line
SELECT
    Note,
    REGEXP_COUNT(Note, N'\d{3}') AS StatusCodeCount
FROM dbo.DemoNotes
WHERE REGEXP_LIKE(Note, N'Errors:');
-- Expect: 3  (404, 500, 503)

-- Compat workaround tip (if level < 170 and REGEXP_LIKE blocked):
-- REGEXP_COUNT(col, pat) > 0  ≈  REGEXP_LIKE(col, pat)
SELECT Code
FROM dbo.DemoProducts
WHERE REGEXP_COUNT(Code, N'^[A-Za-z]{2}\d{4}$') > 0;
GO


/* ============================================================================
   5) REGEXP_INSTR — "Where is it?"
      OLD: CHARINDEX (literal only)
      NEW: pattern + 1-based position
   ============================================================================ */

PRINT '======= 5) REGEXP_INSTR =======';

-- OLD way: only finds a fixed literal
SELECT
    N'Order #9042!' AS SampleText,
    CHARINDEX(N'9042', N'Order #9042!') AS StartPos_OLD;

-- NEW way: find first digit run
SELECT
    N'Order #9042!' AS SampleText,
    REGEXP_INSTR(N'Order #9042!', N'\d+') AS StartPos_NEW;
-- Expect: 8   (T-SQL is 1-based — NOT 0 like Python/JS!)

-- return_option: 0 = start, 1 = first char AFTER the match
SELECT
    REGEXP_INSTR(N'Order #9042!', N'\d+', 1, 1, 0) AS StartIndex,  -- 8
    REGEXP_INSTR(N'Order #9042!', N'\d+', 1, 1, 1) AS EndPlusOne;  -- 12
GO


/* ============================================================================
   6) REGEXP_MATCHES — "Every match as a row"
      OLD: loop / recursive CTE / CLR
      NEW: CROSS APPLY → table of matches (great debugger!)
   ============================================================================ */

PRINT '======= 6) REGEXP_MATCHES =======';

-- NEW: pull every hashtag from a note
SELECT
    n.NoteId,
    m.match_id,
    m.start_position,
    m.match_value
FROM dbo.DemoNotes AS n
CROSS APPLY REGEXP_MATCHES(n.Note, N'#\w+') AS m
WHERE REGEXP_LIKE(n.Note, N'#');
-- Expect two rows: #SQL and #DP800

-- Debugger tip: see what '\d{3}' actually matched
SELECT
    m.match_id,
    m.match_value
FROM REGEXP_MATCHES(N'Errors: 404, 500, 503 overnight', N'\d{3}') AS m;
GO


/* ============================================================================
   7) REGEXP_SPLIT_TO_TABLE — "STRING_SPLIT on steroids"
      OLD: STRING_SPLIT only allows ONE single-character delimiter
      NEW: split on commas OR pipes OR spaces with one pattern
   ============================================================================ */

PRINT '======= 7) REGEXP_SPLIT_TO_TABLE =======';

-- OLD way: STRING_SPLIT cannot take ',| ' as a multi-delimiter regex
SELECT value AS Tag_OLD
FROM STRING_SPLIT(N'SQL, Python; AI | RAG', N',');
-- Problem: still has spaces / other delimiters left over

-- NEW way: split on comma, semicolon, pipe, OR whitespace
SELECT
    ordinal,
    value AS Tag_NEW
FROM REGEXP_SPLIT_TO_TABLE(N'SQL, Python; AI | RAG', N'[,;|\s]+');
-- Expect clean rows: SQL, Python, AI, RAG

-- Against a table column
SELECT
    p.Code,
    s.ordinal,
    s.value AS Tag
FROM dbo.DemoProducts AS p
CROSS APPLY REGEXP_SPLIT_TO_TABLE(p.Tags, N'[,;|\s]+') AS s
WHERE REGEXP_LIKE(p.Code, N'^[A-Za-z]{2}\d{4}$');
GO


/* ============================================================================
   8) BONUS — side-by-side "exam trap" reminders (talk only / optional run)
   ============================================================================ */

PRINT '======= 8) EXAM REMINDERS =======';

-- Trap A: MAX column into REPLACE → CAST first (exam habit)
DECLARE @Feedback NVARCHAR(MAX) = N'Customer SSN 123-45-6789 leaked';
SELECT REGEXP_REPLACE(
           CAST(@Feedback AS NVARCHAR(4000)),
           N'\d{3}-\d{2}-(\d{4})',
           N'XXX-XX-\1'
       ) AS MaskedForExam;

-- Trap B: no lookarounds in RE2 (this should ERROR — for teaching)
-- Uncomment to show the failure in class:
-- SELECT REGEXP_LIKE(N'$42', N'(?<=\$)\d+');

-- Trap C: flag 'g' is INVALID (JavaScript habit) — this should ERROR
-- Uncomment to show:
-- SELECT REGEXP_LIKE(N'abc', N'a', 'g');

-- Trap D: good flags  (note: flags argument is varchar — use 'i', never N'i')
-- REGEXP_LIKE is BOOLEAN — cannot put it bare in the SELECT list (Msg 156).
-- Wrap with IIF / CASE to return 1 or 0.
SELECT
    IIF(REGEXP_LIKE(N'SQL Server', N'^sql'),     1, 0) AS DefaultSensitive,  -- 0
    IIF(REGEXP_LIKE(N'SQL Server', N'^sql', 'i'), 1, 0) AS WithIgnoreCase;    -- 1
GO


/* ============================================================================
   9) CLEANUP (optional — run at end of session)
   ============================================================================ */
/*
USE master;
GO
ALTER DATABASE RegexDemo SET SINGLE_USER WITH ROLLBACK IMMEDIATE;
DROP DATABASE RegexDemo;
GO
*/

PRINT N'Demo complete. Ask: which function will you try first — REPLACE or SPLIT_TO_TABLE?';
GO
