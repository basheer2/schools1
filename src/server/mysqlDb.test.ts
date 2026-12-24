import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGradeRowId,
  buildMysqlPoolConfig,
  buildStudentRowId,
  checkMysqlStatus,
  isMysqlConfigured,
  mapDurationLabelToDays,
  MYSQL_SCHEMA_STATEMENTS,
} from './mysqlDb.ts';

describe('Aiven MySQL persistence module', () => {
  it('builds pool config with Aiven SSL, default port 3306, defaultdb, and connectionLimit 10', () => {
    const cfg = buildMysqlPoolConfig({
      DB_HOST: 'mysql-test.aivencloud.com',
      DB_PORT: '14923',
      DB_USER: 'avnadmin',
      DB_PASSWORD: 'secret-value',
      DB_NAME: 'najah_prod',
    });

    assert.equal(cfg.host, 'mysql-test.aivencloud.com');
    assert.equal(cfg.port, 14923);
    assert.equal(cfg.user, 'avnadmin');
    assert.equal(cfg.password, 'secret-value');
    assert.equal(cfg.database, 'najah_prod');
    assert.deepEqual(cfg.ssl, { rejectUnauthorized: false });
    assert.equal(cfg.waitForConnections, true);
    assert.equal(cfg.connectionLimit, 10);

    const defaults = buildMysqlPoolConfig({
      DB_HOST: 'host',
      DB_USER: 'user',
      DB_PASSWORD: 'pw',
    });
    assert.equal(defaults.port, 3306);
    assert.equal(defaults.database, 'defaultdb');
  });

  it('detects whether Aiven MySQL credentials are configured', () => {
    assert.equal(isMysqlConfigured({}), false);
    assert.equal(isMysqlConfigured({ DB_HOST: 'h', DB_USER: 'u' }), false);
    assert.equal(
      isMysqlConfigured({ DB_HOST: 'h', DB_USER: 'u', DB_PASSWORD: 'p' }),
      true
    );
  });

  it('defines all 8 required normalized tables with CREATE TABLE IF NOT EXISTS', () => {
    const expectedTables = [
      'platform_settings',
      'subscription_plans',
      'schools',
      'users',
      'students',
      'academic_grades',
      'financial_records',
      'password_resets',
    ];
    assert.equal(MYSQL_SCHEMA_STATEMENTS.length, expectedTables.length);
    for (const table of expectedTables) {
      const found = MYSQL_SCHEMA_STATEMENTS.some((ddl) =>
        ddl.includes(`CREATE TABLE IF NOT EXISTS ${table}`)
      );
      assert.ok(found, `Missing schema DDL for table: ${table}`);
    }
  });

  it('maps subscription duration labels and deterministic student/grade row IDs', () => {
    assert.equal(mapDurationLabelToDays('شهري'), 30);
    assert.equal(mapDurationLabelToDays('فصلي'), 120);
    assert.equal(mapDurationLabelToDays('سنوي'), 365);

    const sid = buildStudentRowId('sch-alnoor', '204815', '2025 - 2026');
    assert.equal(sid, 'sch-alnoor::204815::2025-2026');
    assert.equal(buildGradeRowId(sid, 'الفصل الدراسي الأول'), `${sid}::t1`);
    assert.equal(buildGradeRowId(sid, 'الفصل الدراسي الثاني'), `${sid}::t2`);
    assert.equal(buildGradeRowId(sid, 'full'), `${sid}::yr`);
  });

  it('reports disconnected cleanly when pool is null or unconfigured', async () => {
    const status = await checkMysqlStatus(null);
    assert.equal(status.connected, false);
    assert.equal(status.provider, 'Aiven MySQL');
    assert.ok(status.error && status.error.length > 0);
  });
});
