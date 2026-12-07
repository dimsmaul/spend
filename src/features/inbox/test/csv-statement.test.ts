import { describe, expect, it } from 'bun:test';

import { fakeSupabase } from '@/test/fakeSupabase';
import { markImported, parseStatement, readDate, splitCsv } from '../import/csv-statement';
import { importCsvStatement } from '../query/csv-import';

const TODAY = '2026-12-01';

describe('splitCsv', () => {
  it('honours quotes, picks the delimiter and skips empty lines', () => {
    expect(splitCsv('﻿a;b;c\r\n\r\n"x;y";"say ""hi""";3\n')).toEqual([
      ['a', 'b', 'c'],
      ['x;y', 'say "hi"', '3'],
    ]);
  });
});

describe('readDate', () => {
  it('reads day-first, ISO and month-name dates', () => {
    expect(readDate('05/11/2026', TODAY)).toBe('2026-11-05');
    expect(readDate('2026-11-05 10:22:00', TODAY)).toBe('2026-11-05');
    expect(readDate('5 Agu 26', TODAY)).toBe('2026-08-05');
    expect(readDate('05-Okt-2026', TODAY)).toBe('2026-10-05');
  });

  it('puts a date without a year in the past', () => {
    expect(readDate("'30/11", TODAY)).toBe('2026-11-30');
    expect(readDate('31/12', TODAY)).toBe('2025-12-31');
  });

  it('rejects what is not a real date', () => {
    for (const value of ['31/02/2026', 'PEND', '', 'Saldo Awal']) {
      expect(readDate(value, TODAY)).toBeNull();
    }
  });
});

describe('parseStatement', () => {
  it('reads a BCA-style export with DB and CR and preamble lines', () => {
    const statement = parseStatement(
      [
        'No. Rekening : 123',
        'Tanggal Transaksi,Keterangan,Cabang,Jumlah,Saldo',
        "'05/11,\"KOPI, KENANGAN\",0000,\"25,000.00 DB\",\"1,000,000.00\"",
        "'06/11,GAJI,0000,\"9,500,000.00 CR\",\"10,500,000.00\"",
        'PEND,TERTUNDA,0000,"10,000.00 DB",0',
        'Saldo Akhir,,,,',
      ].join('\n'),
      TODAY,
    );
    expect(statement).toEqual({
      rows: [{ date: '2026-11-05', description: 'KOPI, KENANGAN', amount: 25_000 }],
      incoming: 1,
      unreadable: 2,
    });
  });

  it('reads Indonesian decimals without multiplying them by 100', () => {
    const statement = parseStatement(
      'Tanggal;Uraian;Debet;Kredit\n01/11/2026;Listrik;15.000,00;0,00\n02/11/2026;Setoran;0,00;50.000,00',
      TODAY,
    );
    expect(statement?.rows).toEqual([
      { date: '2026-11-01', description: 'Listrik', amount: 15_000 },
    ]);
    expect(statement?.incoming).toBe(1);
  });

  it('uses the sign when the file has negative amounts', () => {
    const statement = parseStatement(
      'Date,Description,Amount\n2026-11-01,Coffee,-30000\n2026-11-02,Refund,10000',
      TODAY,
    );
    expect(statement?.rows).toEqual([{ date: '2026-11-01', description: 'Coffee', amount: 30_000 }]);
    expect(statement?.incoming).toBe(1);
  });

  it('uses a type column or an unnamed DB/CR column', () => {
    const typed = parseStatement('Tanggal,Keterangan,Nominal,Jenis\n01/11/2026,A,1000,D\n01/11/2026,B,2000,K', TODAY);
    expect([typed?.rows.map((r) => r.description), typed?.incoming]).toEqual([['A'], 1]);
    const beside = parseStatement('Tanggal,Keterangan,Jumlah,\n01/11/2026,A,1000,DB\n01/11/2026,B,2000,CR', TODAY);
    expect([beside?.rows.map((r) => r.description), beside?.incoming]).toEqual([['A'], 1]);
  });

  it('keeps every row, not just the first five', () => {
    const lines = Array.from({ length: 40 }, (_, i) => `01/11/2026,Item ${i},1000`);
    expect(parseStatement(['Tanggal,Keterangan,Jumlah', ...lines].join('\n'), TODAY)?.rows).toHaveLength(40);
  });

  it('refuses a file without a recognisable header', () => {
    expect(parseStatement('foo,bar\n1,2', TODAY)).toBeNull();
    expect(parseStatement('', TODAY)).toBeNull();
  });
});

describe('markImported', () => {
  it('marks only as many identical rows as were imported before', () => {
    const coffee = { date: '2026-11-01', description: 'Kopi', amount: 25_000 };
    const marked = markImported([coffee, coffee], [{ ...coffee, description: 'KOPI' }]);
    expect(marked.map((r) => r.imported)).toEqual([true, false]);
  });
});

describe('importCsvStatement', () => {
  const WALLET = '11111111-1111-1111-1111-111111111111';
  const csv = [
    'Tanggal;Keterangan;Jumlah;',
    '01/11/2026;Warung Sintetis;25.000;DB',
    '01/11/2026;Warung Sintetis;25.000;DB',
    '02/11/2026;;10.000;DB',
    '03/11/2026;Gaji Contoh;5.000.000;CR',
  ].join('\n');
  const describeRow = (n: number) => `Contoh #${n}`;

  it('adds money-out rows as drafts and skips them on a second import', async () => {
    const statement = parseStatement(csv, '2026-12-05')!;
    expect(statement.incoming).toBe(1);
    expect(await importCsvStatement(statement, WALLET, 'synthetic.csv', describeRow)).toEqual({ added: 3, skipped: 0 });
    const drafts = fakeSupabase.tables.transaction_inbox;
    expect(drafts.map((d) => [d.source, d.date, Number(d.amount), d.description, d.wallet_id, d.status])).toEqual([
      ['BANK_CSV', '2026-11-01', 25000, 'Warung Sintetis', WALLET, 'PENDING'],
      ['BANK_CSV', '2026-11-01', 25000, 'Warung Sintetis', WALLET, 'PENDING'],
      ['BANK_CSV', '2026-11-02', 10000, 'Contoh #3', WALLET, 'PENDING'],
    ]);
    expect(await importCsvStatement(statement, WALLET, 'synthetic.csv', describeRow)).toEqual({ added: 0, skipped: 3 });
    expect(fakeSupabase.tables.transaction_inbox).toHaveLength(3);
  });
});
