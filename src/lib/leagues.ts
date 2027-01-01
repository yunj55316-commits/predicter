export type League = {
  slug: string;
  name: string;
  short: string;
  /** Relative strength used to compare teams across competitions. 0 = cup / no table. */
  strength: number;
  table: boolean;
};

const L = (slug: string, name: string, short: string, strength: number, table = strength > 0): League => ({
  slug,
  name,
  short,
  strength,
  table,
});

export const LEAGUES: League[] = [
  L("eng.1", "Premier League", "EPL", 1.0),
  L("esp.1", "LaLiga", "LaLiga", 0.93),
  L("ita.1", "Serie A", "Serie A", 0.91),
  L("ger.1", "Bundesliga", "BUN", 0.9),
  L("fra.1", "Ligue 1", "L1", 0.83),
  L("uefa.champions", "Champions League", "UCL", 0),
  L("uefa.europa", "Europa League", "UEL", 0),
  L("uefa.europa.conf", "Conference League", "UECL", 0),
  L("por.1", "Primeira Liga", "POR", 0.72),
  L("ned.1", "Eredivisie", "NED", 0.7),
  L("eng.2", "Championship", "EFL", 0.68),
  L("bel.1", "Belgian Pro League", "BEL", 0.65),
  L("tur.1", "Süper Lig", "TUR", 0.63),
  L("bra.1", "Brasileirão", "BRA", 0.72),
  L("arg.1", "Liga Profesional", "ARG", 0.64),
  L("usa.1", "MLS", "MLS", 0.55),
  L("mex.1", "Liga MX", "MEX", 0.58),
  L("sco.1", "Scottish Premiership", "SCO", 0.52),
  L("gre.1", "Super League Greece", "GRE", 0.55),
  L("ksa.1", "Saudi Pro League", "KSA", 0.55),
  L("esp.2", "LaLiga 2", "ESP2", 0.6),
  L("ger.2", "2. Bundesliga", "GER2", 0.6),
  L("ita.2", "Serie B", "ITA2", 0.58),
  L("fra.2", "Ligue 2", "FRA2", 0.52),
  L("eng.3", "League One", "EFL1", 0.48),
  L("eng.4", "League Two", "EFL2", 0.4),
  L("jpn.1", "J.League", "JPN", 0.55),
  L("aus.1", "A-League", "AUS", 0.42),
  L("col.1", "Primera A Colombia", "COL", 0.5),
  L("chn.1", "Chinese Super League", "CHN", 0.4),
  L("rsa.1", "South African Premiership", "RSA", 0.4),
  L("ind.1", "Indian Super League", "IND", 0.32),
  L("eng.fa", "FA Cup", "FAC", 0),
  L("eng.league_cup", "Carabao Cup", "EFLC", 0),
  L("esp.copa_del_rey", "Copa del Rey", "CDR", 0),
  L("ita.coppa_italia", "Coppa Italia", "CIT", 0),
  L("ger.dfb_pokal", "DFB Pokal", "DFB", 0),
  L("conmebol.libertadores", "Copa Libertadores", "LIB", 0),
  L("uefa.nations", "Nations League", "UNL", 0),
  L("fifa.friendly", "International Friendlies", "INT", 0),
];

export const LEAGUE_MAP = new Map(LEAGUES.map((l) => [l.slug, l]));
export const leagueName = (slug: string, fallback = "Other") => LEAGUE_MAP.get(slug)?.name ?? fallback;
