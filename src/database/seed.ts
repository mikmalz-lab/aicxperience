import { query } from '../config/database';
import { connectDB } from '../config/database';
import { logger } from '../utils/logger';

const sampleOutlets = [
  {
    name: 'Waroeng SS Kaliurang',
    code: 'WSS-JOG-001',
    address: 'Jl. Kaliurang KM 5, Depok, Sleman',
    city: 'Yogyakarta',
    province: 'DI Yogyakarta',
    latitude: -7.7692,
    longitude: 110.3858,
    phone: '0274-111-001',
    wa_kasir_number: '6281200000001',
    order_link: 'https://order.waroengss.com/kaliurang',
    operating_hours: {
      mon: { open: '10:00', close: '22:00' },
      tue: { open: '10:00', close: '22:00' },
      wed: { open: '10:00', close: '22:00' },
      thu: { open: '10:00', close: '22:00' },
      fri: { open: '10:00', close: '23:00' },
      sat: { open: '09:00', close: '23:00' },
      sun: { open: '09:00', close: '22:00' },
    },
    max_capacity: 120,
  },
  {
    name: 'Waroeng SS Seturan',
    code: 'WSS-JOG-002',
    address: 'Jl. Seturan Raya No. 15, Seturan, Depok, Sleman',
    city: 'Yogyakarta',
    province: 'DI Yogyakarta',
    latitude: -7.7754,
    longitude: 110.4035,
    phone: '0274-111-002',
    wa_kasir_number: '6281200000002',
    order_link: 'https://order.waroengss.com/seturan',
    operating_hours: {
      mon: { open: '10:00', close: '22:00' },
      tue: { open: '10:00', close: '22:00' },
      wed: { open: '10:00', close: '22:00' },
      thu: { open: '10:00', close: '22:00' },
      fri: { open: '10:00', close: '23:00' },
      sat: { open: '09:00', close: '23:00' },
      sun: { open: '09:00', close: '22:00' },
    },
    max_capacity: 100,
  },
  {
    name: 'Waroeng SS Demangan',
    code: 'WSS-JOG-003',
    address: 'Jl. Demangan Baru No. 26, Caturtunggal, Depok, Sleman',
    city: 'Yogyakarta',
    province: 'DI Yogyakarta',
    latitude: -7.7836,
    longitude: 110.3946,
    phone: '0274-111-003',
    wa_kasir_number: '6281200000003',
    order_link: 'https://order.waroengss.com/demangan',
    operating_hours: {
      mon: { open: '10:00', close: '22:00' },
      tue: { open: '10:00', close: '22:00' },
      wed: { open: '10:00', close: '22:00' },
      thu: { open: '10:00', close: '22:00' },
      fri: { open: '10:00', close: '23:00' },
      sat: { open: '09:00', close: '23:00' },
      sun: { open: '09:00', close: '22:00' },
    },
    max_capacity: 80,
  },
];

export async function seedDatabase(): Promise<void> {
  await connectDB();
  logger.info('🌱 Seeding database...');

  for (const outlet of sampleOutlets) {
    await query(
      `INSERT INTO outlets (name, code, address, city, province, latitude, longitude, phone, wa_kasir_number, order_link, operating_hours, max_capacity)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
       ON CONFLICT (code) DO UPDATE SET
         name = EXCLUDED.name,
         address = EXCLUDED.address,
         wa_kasir_number = EXCLUDED.wa_kasir_number,
         order_link = EXCLUDED.order_link,
         updated_at = NOW()`,
      [
        outlet.name, outlet.code, outlet.address, outlet.city, outlet.province,
        outlet.latitude, outlet.longitude, outlet.phone, outlet.wa_kasir_number,
        outlet.order_link, JSON.stringify(outlet.operating_hours), outlet.max_capacity,
      ]
    );
    logger.info(`  ✅ Seeded: ${outlet.name}`);
  }

  logger.info('✅ Seeding complete');
  process.exit(0);
}

seedDatabase().catch((err) => {
  logger.error(err, '❌ Seed failed');
  process.exit(1);
});
