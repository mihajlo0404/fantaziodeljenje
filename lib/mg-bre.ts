/*
 * MG bre: dnevna pitanja o Matematičkoj gimnaziji. Za svako pitanje upisuješ jedan odgovor;
 * što je odgovor ređi (manje ljudi bi ga se setilo), to nosi više poena:
 *   10 = svi to znaju · 30 = zna pola odeljenja · 60 = retko · 85 = duboko
 * Bodovi su procena čestoće, napravljena uz izvore navedene kod svakog pitanja.
 * Novi dan = novi unos u DIVES (datum po beogradskom vremenu).
 */

export type Points = 10 | 30 | 60 | 85;

export const TIERS: Record<Points, string> = {
  10: "Svi to znaju",
  30: "Pola odeljenja",
  60: "Retko",
  85: "Duboko",
};

export type Answer = {
  /** kako se odgovor prikazuje */
  label: string;
  points: Points;
  /** sve što se priznaje (bez kvačica, mala slova, svejedno) */
  accept: string[];
};

export type Question = { id: string; text: string; hint?: string; answers: Answer[] };
export type Dive = { date: string; questions: Question[] };

/** „đžčćš" → „dzccs", mala slova, bez interpunkcije i duplih razmaka */
export function normalize(s: string) {
  return s
    .toLowerCase()
    .replace(/dj/g, "d")
    .replace(/đ/g, "d")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Osoba: priznaje se puno ime (u bilo kom redosledu) i samo prezime;
 * `first: true` priznaje i samo ime (za tetkice, koje svi znaju po imenu).
 */
function person(label: string, points: Points, opts: { first?: boolean; also?: string[] } = {}): Answer {
  const [first, ...rest] = label.split(" ");
  const last = rest.join(" ");
  const accept = [label, `${last} ${first}`, last, ...rest.filter((w) => w.length > 3)];
  if (opts.first) accept.push(first);
  return { label, points, accept: [...accept, ...(opts.also ?? [])] };
}

const thing = (label: string, points: Points, ...also: string[]): Answer => ({ label, points, accept: [label, ...also] });

/* ---------------- nastavnici (mg.edu.rs, nastavno osoblje, decembar 2026) ---------------- */

const CURRENT_TEACHERS = [
  // matematika
  "Sandra Andrić", "Borislav Gajić", "Danijel Đorđević", "Miloš Đorić", "Milica Živanović Cukić",
  "Danica Zečević Brković", "Verica Ilić", "Božidar Jovanović", "Aleksandar Jović", "Miljan Knežević",
  "Mihailo Krstić", "Milan Lazarević", "Katarina Lukić", "Bojana Matić", "Petar Melentijević",
  "Aleksandar Miladinović", "Milica Mišojčić Ognjanović", "Matija Milović", "Nikola Mitrinović",
  "Stefan Mitrović", "Kristina Mićić", "Magdalena Ovaskainen", "Vojislav Pantić", "Aleksandar Pejčev",
  "Luka Perović", "Marek Svetlik", "Stefan Spalević", "Srđan Stefanović", "Jelena Čavić", "Vladimir Šarić",
  // informatika
  "Ivan Alimpić", "Nina Alimpić", "Miloš Arsić", "Mina Blagojević", "Duša Vuković", "Kosta Đurišić",
  "Marina Đurišić", "Mijodrag Đurišić", "Snežana Jelić", "Ivana Jovanović", "Stanka Matković",
  "Danko Miladinović", "Lana Popović", "Sanja Radosavljević", "Aleksa Cukić", "Tamara Šekularac Obradović",
  // fizika i astronomija
  "Đorđe Bogdanović", "Snežana Bulajić", "Dragoljub Gočanin", "Aleksandra Gočanin", "Dragica Ivković",
  "Višnja Jovanović", "Stefan Katić", "Duško Latas", "Katarina Matić", "Jovica Milisavljević",
  "Stanko Nikolić", "Dragana Pivaš", "Danilo Rakonjac", "Branislav Cvetković", "Slobodan Spremo",
  // ostali predmeti
  "Anika Vlajić", "Ivana Vuković", "Svetlana Jocić", "Desanka Mijanović", "Jelena Popović", "Jasmina Stošić",
  "Sandra Angelovski", "Dušica Antanasković", "Jelena Ivanišević", "Jelena Novović", "Anđelka Petrović",
  "Julijana Rudić", "Damjan Bošković", "Gordana Zarić", "Ivana Milošević", "Ivana Miškeljin",
  "Nataša Šturbek", "Mirjana Repac", "Siniša Mitrić", "Jovana Kuzmanov", "Milan Anđelković",
  "Tamara Đorić Šparović", "Aleksandar Glavnik", "Nataša Đuka", "Sava Čunjak", "Jovana Vlaški",
  "Ivan Vukajlović", "Uroš Mišić", "Zoran Nikolić", "Zoran Ilić", "Aleksandar Urošević", "Lepa Petković",
];

export const DIVES: Dive[] = [
  {
    date: "2026-12-16",
    questions: [
      {
        id: "tetkica",
        text: "Navedi ime tetkice iz MG",
        hint: "Dovoljno je ime.",
        // izvor: mg.edu.rs → tehničko osoblje, služba održavanja čistoće
        answers: [
          person("Snežana Stajić", 30, { first: true }),
          person("Biljana Čakarmiš", 30, { first: true }),
          person("Sandra Škrbić", 30, { first: true }),
          person("Milijanka Đinović", 60, { first: true }),
          person("Davorka Smiljanić", 60, { first: true }),
        ],
      },
      {
        id: "nastavnik",
        text: "Navedi bilo kog nastavnika koji je ikada radio u MG",
        hint: "Ime i prezime ili samo prezime.",
        // izvori: mg.edu.rs (nastavno osoblje), Wikipedia (direktori od 1966)
        answers: [
          person("Srđan Ognjanović", 10),
          person("Mirjana Katić", 10),
          person("Teodor fon Burg", 10, { also: ["teodor von burg", "fon burg", "von burg", "teodor"] }),
          person("Luka Milićević", 30),
          person("Dragan Urošević", 30),
          person("Voja Radovanović", 30, { also: ["vojislav radovanovic"] }),
          person("Igor Salom", 30),
          person("Milan Raspopović", 30),
          ...CURRENT_TEACHERS.map((n) => person(n, 30)),
          person("Zoran Kadelburg", 60),
          person("Vladimir Dragović", 60),
          person("Ljubomir Protić", 60),
          person("Nataša Čaluković", 60),
          person("Ljubomir Cukić", 60),
          person("Vladimir Janković", 60),
          person("Milan Božić", 60),
          person("Dušan Adnađević", 85),
          person("Ranko Radovanović", 85),
        ],
      },
      {
        id: "imo",
        text: "Navedi jednog učenika koji je osvojio zlatnu medalju na IMO",
        hint: "Međunarodna matematička olimpijada, za Srbiju ili Jugoslaviju.",
        // izvor: imo-official.org, rezultati SRB i YUG
        answers: [
          person("Teodor fon Burg", 10, { also: ["teodor von burg", "fon burg", "von burg", "teodor"] }),
          person("Dobrica Jovanović", 30, { first: true }),
          person("Pavle Martinović", 30),
          person("Aleksa Milojević", 30),
          person("Luka Milićević", 30),
          person("Stefan Šebez", 30),
          person("Jelena Ivančić", 60),
          person("Žarko Ranđelović", 60),
          person("Aleksa Konstantinov", 60),
          person("Dušan Đukić", 60),
          person("Mladen Radojević", 85),
          person("Rade Todorović", 85),
          person("Mladen Despić", 85),
          person("Miodrag Živković", 85),
          person("Jožef Varga", 85, { also: ["jozef b varga"] }),
          person("Franc Dacar", 85),
        ],
      },
      {
        id: "ipho",
        text: "Navedi jednog učenika koji je osvojio zlatnu medalju na IPhO",
        hint: "Međunarodna olimpijada iz fizike, za Srbiju ili Jugoslaviju.",
        // izvor: ipho-unofficial.org (SRB, YUG) i vesti o 47. IPhO 2016.
        answers: [
          person("Mihajlo Sporić", 30),
          person("Dušan Đorđević", 30),
          person("Nikola Šibalić", 60),
          person("Đorđe Radičević", 60),
          person("Antonije Đorđević", 85),
        ],
      },
      {
        id: "alumni",
        text: "Bivši učenik MG poznat široj javnosti",
        // izvori: Wikipedia (Matematička gimnazija), Danas, N1
        answers: [
          person("Teodor fon Burg", 10, { also: ["teodor von burg", "fon burg", "von burg", "teodor"] }),
          person("Slobodan Soro", 30),
          person("Alisa Marić", 30),
          person("Luka Milićević", 30),
          person("Srđan Ognjanović", 30),
          person("Radomir Saičić", 30),
          person("Nenad Bogdanović", 60),
          person("Milorad Milinković", 60),
          person("Sanja Živanović", 60),
          person("Jelena Mekvilijams", 60, { also: ["jelena mcwilliams", "mcwilliams", "mekviliams"] }),
          person("Marija Jelić", 85),
          person("Aleksandra Smiljanić", 60),
          person("Dejan Ristanović", 60),
          person("Zoran Kadelburg", 60),
          person("Mirjana Katić", 60),
          person("Dušan Đukić", 60),
          person("Dejan Cvetković", 85),
          person("Samir Salim", 85),
          person("Rajko Jokanović", 85),
          person("Dušan Milijančević", 85),
        ],
      },
      {
        id: "ulica",
        text: "Ulica u krugu od 500 m od škole",
        hint: "Škola je u Kraljice Natalije 37.",
        // izvor: OpenStreetMap, imenovane ulice na 500 m od 44.80917, 20.46161
        answers: [
          thing("Kraljice Natalije", 10, "narodnog fronta", "kraljice natalije ulica"),
          thing("Balkanska", 10),
          thing("Kralja Milana", 10),
          thing("Nemanjina", 30),
          thing("Kneza Miloša", 30),
          thing("Admirala Geprata", 30),
          thing("Resavska", 30),
          thing("Terazije", 30),
          thing("Prizrenska", 30),
          thing("Gavrila Principa", 30),
          thing("Trg Nikole Pašića", 30),
          thing("Bulevar kralja Aleksandra", 10, "bulevar", "bulevar kralja aleksandra ulica"),
          thing("Andrićev venac", 60),
          thing("Hajduk Veljkov venac", 60),
          thing("Lomina", 60),
          thing("Dobrinjska", 60),
          thing("Masarikova", 60),
          thing("Nušićeva", 60),
          thing("Dečanska", 60),
          thing("Krunska", 60),
          thing("Svetog Marka", 60),
          thing("Takovska", 60),
          thing("Karađorđeva", 60),
          thing("Njegoševa", 60),
          thing("Birčaninova", 60),
          thing("Sarajevska", 60),
          thing("Savski trg", 60),
          thing("Lazarevićeva", 85),
          thing("Mišarska", 85),
          thing("Pajsijeva", 85),
          thing("Lička", 85),
          thing("Vlajkovićeva", 85),
          thing("Arhiepiskopa Danila", 85),
          thing("Aleksandra Glišića", 85),
          thing("Dr Aleksandra Kostića", 85, "aleksandra kostica"),
          thing("Dragoslava Jovanovića", 85),
          thing("Joakima Vujića", 85),
          thing("Kosovke devojke", 85),
          thing("Luke Ćelovića Trebinjca", 85, "luke celovica"),
          thing("Mihaila Bogićevića", 85),
          thing("Milovana Milovanovića", 85),
          thing("Bezistan", 85),
          thing("Čavketov pasaž", 85),
        ],
      },
      {
        id: "prodavnica",
        text: "Bilo kakva prodavnica u krugu od 200 m od škole",
        hint: "Naziv radnje, ne vrsta.",
        // izvor: OpenStreetMap, radnje na 200 m od škole
        answers: [
          thing("Idea", 10, "ideja"),
          thing("Maxi", 10, "maxi go", "maksi"),
          thing("Pekara Anđelko", 30, "andjelko", "andelko"),
          thing("Moj kiosk", 30, "kiosk", "trafika"),
          thing("Naš Čiča Gliša", 60, "cica glisa"),
          thing("Pekara Nina", 60, "nina"),
          thing("Apoteka 1. maj", 60, "apoteka 1 maj", "1 maj", "apoteka beograd"),
          thing("Eduka", 60, "knjizara eduka"),
          thing("Službeni glasnik", 60, "knjizara sluzbeni glasnik"),
          thing("KK Partizan Shop", 60, "partizan shop", "partizan"),
          thing("Alpina", 60),
          thing("Bosch", 85),
          thing("Stepland", 85),
          thing("Horus", 85),
          thing("Extreme", 85),
          thing("Max Phone", 85),
          thing("Roaming", 85),
          thing("Medifit", 85),
          thing("Mitros Music", 85),
          thing("Mrvica", 85),
          thing("Bonatti Outlet", 85, "bonatti"),
          thing("Opposite", 85),
          thing("Look up", 85),
          thing("Akademija", 85, "kopirnica akademija"),
          thing("Prodavnica SPC", 85, "prodavnica srpske pravoslavne crkve"),
        ],
      },
    ],
  },
];

/** Najčešći (najjeftiniji) odgovor koji se poklapa, da ista reč ne donese više nego što treba. */
export function match(q: Question, input: string): Answer | null {
  const n = normalize(input);
  if (!n) return null;
  const hits = q.answers.filter((a) => a.accept.some((x) => normalize(x) === n));
  return hits.sort((a, b) => a.points - b.points)[0] ?? null;
}

/** Pitanja za dan (YYYY-MM-DD); ako za taj dan nema, poslednji raniji. */
export function diveFor(date: string): Dive | null {
  const past = DIVES.filter((d) => d.date <= date).sort((a, b) => b.date.localeCompare(a.date));
  return past[0] ?? null;
}
