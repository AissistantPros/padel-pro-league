import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://zgyygturgesoxlpniwic.supabase.co';
const SERVICE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InpneXlndHVyZ2Vzb3hscG5pd2ljIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY4NzMxNjksImV4cCI6MjExMjQ0OTE2OX0.WPU7qekohB3lsU-11VAtV_OJ1hWYiAwHUnVGNlQzjLQ';

const supabase = createClient(SUPABASE_URL, SERVICE_KEY);

async function resetToChelasOpen() {
  console.log('🧹 Reiniciando Supabase en ceros para Chelas Open Padel Tour...');

  // 1. Wipe all players
  const { error: errPlayers } = await supabase.from('players').delete().neq('id', '___none___');
  if (errPlayers) console.error('Error limpiando players:', errPlayers.message);
  else console.log('✅ Tabla players vaciada.');

  // 2. Seed only Super Admin (Esteban Reyna)
  const superAdminPlayer = {
    id: 'p_1',
    firstName: 'Esteban',
    lastName: 'Reyna',
    name: 'Esteban Reyna',
    nickname: 'El Arquitecto',
    phone: '+52 998 123 4567',
    email: 'esteban@chelasopen.com',
    category: '5ta',
    subLevel: 'media',
    initialCategoryScore: 5,
    role: 'superadmin',
    pin: 'EST99',
    registeredAt: new Date().toISOString().split('T')[0],
    isActive: true,
    loginCount: 0,
    activeClicks: 0,
  };

  const { error: errSeed } = await supabase.from('players').upsert({
    id: superAdminPlayer.id,
    data: superAdminPlayer,
    updated_at: new Date().toISOString(),
  });
  if (errSeed) console.error('Error creando Super Admin:', errSeed.message);
  else console.log('✅ Super Admin (Esteban Reyna, PIN: EST99) listo.');

  // 3. Wipe all tournament days
  const { error: errDays } = await supabase.from('tournament_days').delete().neq('id', '___none___');
  if (errDays) console.error('Error limpiando tournament_days:', errDays.message);
  else console.log('✅ Tabla tournament_days vaciada.');

  // 4. Wipe grand finale
  const { error: errFinale } = await supabase.from('grand_finale').delete().neq('id', '___none___');
  if (errFinale) console.error('Error limpiando grand_finale:', errFinale.message);
  else console.log('✅ Tabla grand_finale vaciada.');

  // 5. Wipe pending requests, rescue leads, deleted tombstones
  await supabase.from('tournament_settings').delete().in('id', [
    'registration_requests',
    'out_of_category_leads',
    'deleted_player_ids',
  ]);
  console.log('✅ Solicitudes pendientes, rescates y tombstones limpiados.');

  // 6. Set official Chelas Open Padel Tour main_config
  const chelasConfig = {
    tournamentName: 'Chelas Open Padel Tour',
    editionNumber: 1,
    editionName: 'Chelas Open Padel Tour • Temporada 1',
    tournamentLogoUrl: '/logo.jpg',
    courtNames: ['Pista 1', 'Pista 2', 'Pista 3', 'Pista 4', 'Pista 5', 'Pista 6'],
    adminPin: 'CHELA',
    superAdminPin: 'EST99',
    telegramUsername: 'Estebanri',
    telegramBotToken: '8990462672:AAFx0KenD6TUHDwHTHtU_3XP96xZazWhl9g',
    telegramChatId: '1575757414',
    rankingSystem: 'total_points',
    bayesianFactorK: 4,
    attendanceBonusPoints: 0.5,
    tieBreakMaxPoints: 10,
  };

  const { error: errConfig } = await supabase.from('tournament_settings').upsert({
    id: 'main_config',
    data: chelasConfig,
    updated_at: new Date().toISOString(),
  });
  if (errConfig) console.error('Error guardando main_config:', errConfig.message);
  else console.log('✅ Configuración oficial de Chelas Open Padel Tour guardada en Supabase.');

  console.log('\n🍺🎾 ¡Todo puesto en ceros para el Chelas Open Padel Tour!');
}

resetToChelasOpen();
