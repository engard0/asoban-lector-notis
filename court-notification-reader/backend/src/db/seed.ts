import bcrypt from 'bcrypt';
import { pool } from './pool';
import { logger } from '../config/logger';

async function seed() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Create default department
    const { rows: depts } = await client.query(`
      INSERT INTO departments (name, code)
      VALUES ('Departamento Civil', 'CIVIL'),
             ('Departamento Penal', 'PENAL'),
             ('Departamento Laboral', 'LABORAL')
      ON CONFLICT (code) DO NOTHING
      RETURNING id, code
    `);

    logger.info(`Created ${depts.length} departments`);

    // Create admin user
    const passwordHash = await bcrypt.hash('admin123', 10);
    const deptIds = depts.map(d => d.id);

    await client.query(`
      INSERT INTO users (email, name, password_hash, role, department_ids)
      VALUES ('admin@bufete.com', 'Administrador', $1, 'admin', $2)
      ON CONFLICT (email) DO NOTHING
    `, [passwordHash, deptIds]);

    // Create sample lawyer
    const lawyerHash = await bcrypt.hash('lawyer123', 10);
    await client.query(`
      INSERT INTO users (email, name, password_hash, role, department_ids)
      VALUES ('abogado@bufete.com', 'Abogado de Prueba', $1, 'lawyer', $2)
      ON CONFLICT (email) DO NOTHING
    `, [lawyerHash, deptIds]);

    await client.query('COMMIT');
    logger.info('Seed data created successfully');
    logger.info('Admin user: admin@bufete.com / admin123');
    logger.info('Lawyer user: abogado@bufete.com / lawyer123');
  } catch (err) {
    await client.query('ROLLBACK');
    logger.error('Seed failed', err);
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

seed().catch((err) => {
  logger.error('Seed failed', err);
  process.exit(1);
});
