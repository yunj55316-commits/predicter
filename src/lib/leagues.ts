export type League = { code: string; name: string; country: string; flag: string; tier: number };

const L = (code: string, name: string, country: string, flag: string, tier: number): League => ({
  code,
  name,
  country,
  flag,
  tier,
});

export const LEAGUES: League[] = [
  L("E0", "Premier League", "England", "🏴󠁧󠁢󠁥󠁮󠁧󠁿", 1),
  L("E1", "Championship", "England", "🏴󠁧󠁢󠁥󠁮󠁧󠁿", 2),
  L("E2", "League One", "England", "🏴󠁧󠁢󠁥󠁮󠁧󠁿", 3),
  L("E3", "League Two", "England", "🏴󠁧󠁢󠁥󠁮󠁧󠁿", 4),
  L("EC", "National League", "England", "🏴󠁧󠁢󠁥󠁮󠁧󠁿", 5),
  L("SP1", "La Liga", "Spain", "🇪🇸", 1),
  L("SP2", "La Liga 2", "Spain", "🇪🇸", 2),
  L("I1", "Serie A", "Italy", "🇮🇹", 1),
  L("I2", "Serie B", "Italy", "🇮🇹", 2),
  L("D1", "Bundesliga", "Germany", "🇩🇪", 1),
  L("D2", "2. Bundesliga", "Germany", "🇩🇪", 2),
  L("F1", "Ligue 1", "France", "🇫🇷", 1),
  L("F2", "Ligue 2", "France", "🇫🇷", 2),
  L("N1", "Eredivisie", "Netherlands", "🇳🇱", 1),
  L("P1", "Primeira Liga", "Portugal", "🇵🇹", 1),
  L("B1", "Pro League", "Belgium", "🇧🇪", 1),
  L("T1", "Süper Lig", "Turkey", "🇹🇷", 1),
  L("G1", "Super League", "Greece", "🇬🇷", 1),
  L("SC0", "Premiership", "Scotland", "🏴󠁧󠁢󠁳󠁣󠁴󠁿", 1),
  L("SC1", "Championship", "Scotland", "🏴󠁧󠁢󠁳󠁣󠁴󠁿", 2),
  L("SC2", "League One", "Scotland", "🏴󠁧󠁢󠁳󠁣󠁴󠁿", 3),
  L("SC3", "League Two", "Scotland", "🏴󠁧󠁢󠁳󠁣󠁴󠁿", 4),
];

export const LEAGUE_MAP: Record<string, League> = Object.fromEntries(LEAGUES.map((l) => [l.code, l]));
