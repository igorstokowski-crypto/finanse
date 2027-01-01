// Słownik produktów z polskich paragonów: skrót z kasy → rodzaj, marka, odmiana i wielkość. Działa na urządzeniu, bez AI.
// Wygrywa rodzaj, którego słowo stoi w nazwie najwcześniej („jogurt truskawkowy” to jogurt), a przy remisie dłuższe dopasowanie.
// „~” na początku linii: słabe słowa, np. sama marka; liczą się dopiero, gdy nic innego nie pasuje.
const Slownik = (() => {
  const T = `
# inne
opakowanie: reklamowk|torba|torb |butelka pet|puszka zwrot
# ubrania i dodatki
rajstopy i skarpety: rajst|skarpet
# dom i ogród
papier do drukarki: papier ksero
kwiaty i rośliny: begoni|bratek|kwiat|iglak|lawend|narcyz|pelargon|roza |roze |tulipan|swierk|aster|aksam|lubin|ziemia ogr
# zdrowie i suplementy
elektrolity i suplementy: elektrol|energy gel|dzik energy gel|kreatyna|plus+z|triggy|allnutr|magnez|witamin|kreatyn|zel go act|activ isot|activlab isot
# chemia i kosmetyki
ręcznik papierowy: [a-z]* ?asso recz|recznik|velvet turbo
papier toaletowy: papier|pap toal|velvet pap
środki do prania: persil|kapsulki do pran|perwoll|plyn do pran|proszek do pran|bev p|plyn do pluk|tesori|felce|lenor|silan
płyn do naczyń: ludwik|plyn d nacz|plyn do nacz|fairy
środki do zmywarki: dodatki d zmy|finish|tabletki do zmyw
środki czystości: plyn do szyb|scierk|domestos|gabk|worki|folia|j?n? ?folia|jnfolia
kosmetyki: ola plat kosm|platki kosm|patycz|szampon|mydlo|zel pod|dezodor|pasta do z|chusteczk
# zwierzęta
karma dla zwierząt: karma|whiskas|pedigree|felix
# słodycze i przekąski
ptasie mleczko: ptasie|pta mle|wedel ptasie
kisiel: kis |kisi|gellwe kis|slodk\\w* (?:\\w+ )?kisi
budyń: budyn
galaretka: galar
lody: lod |lody|loda|mochi
żelki: zelki|smiejz|haribo|pico balla|balla
gumy do żucia: gumy|guma |orbit|winterfresh
cukierki: cuk (?!diam|drob|wan)|cukierk|halls|skitt|mentos|tic tac|drops|werther|krowk|draz|liz |lizak|mieszanka slod|oblat
pralinki: pralin|toffifee|kuleczki
baton: baton|protein bar|dzik protein bar|bakalland bp|bat |bato |antybaton|activ prot|activlab sweet|twix|snickers|bounty|milky way|mega grzes|wafel meg grz|klc high pro bat|high pro bat|twist musli|kulki dakt|sba baton
wafelki: wafel|[0-9]+ pak wafel|princess|prince polo|knoppers
ciasto i ciastka: sernik na|papita|herbatnik|biszk|delisana|ciast|cias |babka|panettone|la gran|colomba|rurka|drozdz|mini pacz|rogal|wisnia ciast|panc
kanapka mleczna: kan mlecz|kanapka mlecz
mus: mus |muscap|high protein mus|riso ?prot
pudding: pudding|pud |yopro pud|yo ?pr ?o? ?pud|valio pud
deser: monte|fantasia|tapiok|coco jog|czekolada deser
czekolada: czek|kinder|kindek|agrest w|bajeczny|schoget|cz mil
suszone owoce: true dates|dakt|jablka susz|zurawin|rodzyn
orzechy: orzechy|orzech |nerkow|migdaly|pistacje
krem do smarowania: [a-z]+ [a-z]+ krem pist|nutella|maslo orzech|krem orzech
wafle ryżowe: wafle|eurowafel|fitos|dzik wafle|22 dzik wafle
chipsy: chips|czips|fit ?king|fitking|pringles|lays|oven bak
chrupki: chrup|przysnac|prazynk|pop ?corn
krakersy i paluszki: krak sol|krakers|kraker|lajk|paluszki|paluchy
# napoje
napój energetyczny: dzik en|dzik moj|napoj dzik|energetyk|energy drink|black energ|4 ?energy|nap en[er]*|napoj energ|monster|red ?bull|tiger
napój izotoniczny: 4 move|nap 4 move|oshee|nap lem oshee|activ iso|nap izo|napoj iso|izoton|go activ iso|activ isoto
napój roślinny: lovege|alpro nap|nie mleko|nap ros|nap ows|napoj ows|napoj bar|nap mig|napoj mig|napoj ryz|czek nap ows|tymb nap
cola: cola|coke|coca|nap coc|pepsi|nap pep|dr pepper|nap co|nap gaz co|napoj co|napoj pep|hoop cola
napój gazowany: fanta|sprite|hell|ora hell|schw|nap schw|nap gaz|nap sprite|napoj fant|mojito|oran|ora hel|dzik nap|mirinda|7 ?up|kinley|tonic|tonik|lemoniad|napoj gaz|napoj sprite|napoj schw|napoj miri
ice tea: nestea|napoj nest|ice tea|fuzetea
woda: woda|magnesia|muszyn|zywiec zdr
sok: sok |soki|kubus|tymbark|smaki victo|nektar |hortex sok|cappy
kawa zbożowa: kawa zb|inka|kujawianka
kawa: kawa|classic kawa|espresso
herbata: herb|her mel|her zie|lipton|big activ|zielnik|melis|rumian|zestaw herb
matcha: matcha
# alkohol
cydr: cydr|dobronski
piwo: piw|kozel|karmi |p karmi|harnas|tyskie
wino: wino |porta|st gill|prosecco
# nabiał i jajka
napój mleczny: muller ?milch|muller m |mullerm |shake|napoj mlecz|nap mlecz|napoj kaka
napój proteinowy: m milc|muller ?milch (?:\\w+ )*pro|nap prot|napoj prot|high protein|valio shake|zott nap|napoj mlecz\\w* (?:\\w+ )*prot|posilek akt
skyr pitny: jog\\w* pit\\w* sky|skyr (?:poj )?pit|skyr limo|skyr\\w* (?:\\w+ )*3[36]0 
skyr: skyr|jog\\w* (?!pit)(?:\\w+ )?skyr
serek wiejski: serek wie|se wiejs|ser wiejs
serek: serek|twoj smak|danio|almette|ekolukta|president serek|ser sniad
jogurt pitny: jog\\w* pit|gratka
jogurt: jog |jogurt|yog|kri ?kri|yopro|activia|alpro prot|laciaty prot
kefir: kefir
maślanka: maslank
śmietana: smiet|rama crem
mleko zagęszczone: mleko zag
mleko kokosowe: real thai|mleko kok
mleko: mleko(?!v)|mleka|mlek |mlekswi|mlek uht|uht|lacf mle|laciate
masło: maslo|rama |margaryn
twaróg: twar|twa sern|fig and tw|ser twar|president twar
mozzarella: mozz|mozar|ser mozz
burrata i mascarpone: burrata|mascarp
ser pleśniowy: ser cam|gorgonz|camemb|brie
ser żółty: ser |gouda|cheddar|edam|parmez|sery
jajka: jaj|wysoka grz
# pieczywo
sucharki: suchar|grzank
chleb: chleb|tost |polbag|panini
bagietka: bagiet
bułki: bulk|bulec|bulki|kajzer|ciabat|bajgiel
tortilla: tortil
# suche i przyprawy
kasza dla dzieci: kaszka|sinlac|obia bob|kasz nest
kasza: kasza|kasz |kas man|natu mix grycz
ryż: ryz |ryz$
gnocchi i kluski: maka gno|gnocc|klusk|knedl
makaron: makar|novelle|mak |udon|vermic|spaghet
mąka: maka
płatki i musli: platki|pl corn|musl|muesli|crunchy|granol|otreb|owsiank|odm ows
ketchup: ketch|pudliszk\\w* ketch
musztarda i majonez: muszt|majonez|kamis muszt
pomidory w puszce: passata|konc|kon pom|pomidory kroj|pomidory cale|pomidory bez|dawtona pom|pomidory tikka
pesto i hummus: pesto|hummus
bulion i fix: bulion|kucharek
oliwki: oliwki
oliwa: oliw |oliwa|maeva
ocet: ocet|pocet
cukier: cukier|cuk diam
kakao: kakao
dodatki do pieczenia: proszek do piecz|soda|kwas |kwasek|delecta|gellwe prosz|zelatyn|dr oetker (?:pom|wan|przyp|cuk|zel)
przyprawy: kamis|prymat|kotanyi|przypraw|pieprz|sol 
dżem: dzem|powidl
żurek: zurek|zurku|konc\\w* zur
sos: sos |sos$|dzik barb
warzywa i owoce z puszki: ogorki kon|papryka jalap|pieczarki maryn|gruszki will|helcom|kukurydza slod|fasola |fasola$|fasol heinz
# gotowe jedzenie
zupa: zupa|flaki
sałatka i surówka: surowk|coleslaw|bukiet sur
pizza: pizza|pinsa
pierogi: pierog|perog|bukowka pier|pier z|pier se
danie gotowe: strogon|virtu|filet sos|ryba w sos|szamamm|lasagne|warzywne klop|warz na|zapiek|filet z kaczki w
roślinne zamienniki mięsa: roslin|sante kot|sznycel [wv]eg|burger rosl
krokiety: krok
nuggetsy: nugget
burger: burger|hamburg
frytki i talarki: fryt|talark
kanapka: kanapk|kan rzym|kan pal
# mięso i ryby
tuńczyk: tun |tuncz|stek z tun
łosoś: losos
śledź: sledz|filet ala mat|lisner filet
dorsz: dorsz
inne ryby: ryb|halib|super fish|miruna|morszczuk|mintaj|sopelki wedz|pstrag|makrel|kapitansk|surimi|krewet|ab komand
kabanosy: kaban|kab |tarcz kab
parówki: parow|paro |tarcz par
boczek: boczek|boczk
pasztet: pasz
kiełbasa: kiel z|kiel zyw|kielb|kielbas|morliny kiel|kiel [a-z]* ?kur|frankfurt
wątróbka: watrob
mięso mielone: miel|mielon|m miel|m mielon|mieso miel|mieso kot|mie kot|kebab|nazar
wędlina drobiowa: szy\\w* (?:\\w+ )*(?:z ?)?(?:drob|kur|ind|fil)|szy\\w* \\w*zind|szynk\\w* (?:\\w+ )*indyk|fil\\w* (?:\\w+ )*(?:wedz|piecz|gotow|parz)|filet duda|file pie|kurc got|kurcz got|piers pie|krakus fil|std filet z ?ind|pole drob|poledw\\w* drob|filet gotow
szynka i wędliny: szy|krajanka|mortadel|poled\\w* sopoc|pastrami|vitello|krakowsk|kaszubsk|carpacc|schab ?z ?wedz|hiszp|schab szy|sznycel z szyn
wołowina: wolow|wol |stek|mostek|zebro|antrykot|rostbef|udziec
indyk: indyk|(?:fil|mie|poled|sznyc|piers)\\w* (?!(?:\\w+ )*(?:piecz|gotow|wedz|parz))(?:\\w+ )*z?ind
kurczak: kurcz|kur |skrzyd|cw |cwiart|fil z piersi|filet z piersi|(?:fil|poled|sznyc|medal|rolad|piers)\\w* (?!(?:\\w+ )*(?:piecz|gotow|wedz|parz))(?:\\w+ )*z?kur
wieprzowina: schab|sznycel|karkow|lopatk|medalion|poledwic
# warzywa i owoce
bataty: batat|ziemniak\\w* slodk|ziem sl
ziemniaki: ziemn|kuchado|wlkp ziem
borówki: borow
truskawki: trus
maliny: malin
wiśnie i czereśnie: wisni|wisnie|czeres
brzoskwinie: brzosk
nektarynki: nektaryn
morele: morel
śliwki: sliwk
winogrona: winogr|win jasn|win ciem
banany: banan
jabłka: jabl
gruszki: grusz|gru kon
pomarańcze: pomarancz
mandarynki: mandaryn
cytryny: cytryn
limonki: limonk
grejpfruty: grapef|grejp
pomelo: pomelo
arbuz: arbuz
melon: melon
mango: mango
ananas: ananas|anansy
kiwi: kiwi
awokado: awokad
owoce egzotyczne: kaki |granat|figa |figi |orzech kok|maniok|papaj|marakuj
imbir: imbir
czosnek: czosn
cebula: cebul|szalot|szczypi
marchew: march
pietruszka: pietr
seler: seler
buraki: burak|bur got
dynia: dynia
cukinia: cukin
bakłażan: baklaz
ogórki: ogor
pomidory: pomid|polski pom
papryka: papry|papr
sałata: salat|roszp|rukol|rucol|mix sal|miesz sal|mixsal|cykor|freshline
szpinak: szpin
jarmuż: jarmu
kapusta: kapust|kap kisz|bruksel
brokuł: brok
kalafior: kalaf
kalarepa: kalarep
szparagi: szparag
fasolka: fasolk
kukurydza: kukuryd
pieczarki: pieczar
grzyby: grzyb|kurka |shitak
rzodkiewka: rzodk
kiełki: kielk|kiel rzod
koperek i zioła: koper|bazyli|natka
włoszczyzna: wloszcz|zestaw do kisz
~napój proteinowy: go active|protein|nap 
~skyr: lindah
~czekolada: goplana|wedel
~dodatki do pieczenia: oetker|winiary
`;
  let kind = ''; const R = [], W = [], KIND = {};
  for (const l of T.split('\n')) {
    if (l.startsWith('# ')) { kind = l.slice(2); continue; } const i = l.indexOf(': '); if (i < 0) continue;
    const weak = l[0] === '~', t = l.slice(weak ? 1 : 0, i); (weak ? W : R).push([t, new RegExp('(?<= )(?:' + l.slice(i + 2) + ')')]); KIND[t] ||= kind;
  }
  const flat = s => String(s).toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  // marki własne Kauflandu stoją na początku i sklejają się z nazwą: „K.Skyr”, „STDFilet”, „KBio.Mleko”
  const OWN = [[/^K-?Classic/i, 'K-Classic'], [/^KLC(?=[.\sA-ZĄĆĘŁŃÓŚŹŻp])/, 'K-Classic'], [/^K-?Bio/i, 'K-Bio'], [/^KFav/, 'K-Favourites'], [/^KGold/, 'K-Favourites Gold'], [/^KVeg/, 'K-take it veggie'], [/^K-?SM(?=\s?[A-ZĄĆĘŁŃÓŚŹŻ])/, 'K-SM'], [/^STD/, 'Stąd Takie Dobre'], [/^SBA(?=\s?[A-Z])/, 'SBA'], [/^K\.\s?/, 'K-Classic']];
  const BRANDS = 'Activia|ActivLab|Allnutrition|Almette|Alpro|Aviko|Bakalland|Bakello:bakel|Bakoma:bakom|Bobovita:bobov|Bounty|Coca-Cola:coca (?:cola )?|Coca-Cola:coc cola |Coca-Cola:coke |Celiko|Balla|Delikate:delik|Coppini|Danio|Dawtona|Decomoreno|Delecta|Delisana|Delikate:deli |Delikate:del |Dobroński|Dr Pepper|Dr. Oetker:(?:dr )?oet|Duda:dud|Dzik|Emporio|Fanta:fanta(?!s)|Fig and|FitKing|Fitos|Fizz Up|Foxy|Fruvita:fruv|Galbani:galb|Garwolin|Gellwe|Go Active:go ?act|Halls|Eurowafel|Słodki Kubek|Słodka Chwila|Kraina Zdrowia:krain[a-z]* zdrow|Goong|Goplana|Good Mood|GoVege:go ?vege|GoVege:gv |Grześki|Gusto Bello:gus|Haribo|Heidi|Heinz|Helcom|Helio|Hellena:hell|Herbapol|Hoop|Hortex|Iglotex|Inka|Jamar|Kamis|Karmi|Kinder|Kinder:kindek|Knoppers|Konecki|Kotányi:kotany|Kotlin|Kozel|Krakus|Krasnystaw:krasnyst|Kri Kri:kri ?kri|Kubuś|Kucharek|Kupiec|Lajkonik:lajk|Lay’s:lays|Lindahls:lind[ah]|Lion|Lipton|Lisner|Lovege|Lubella|Ludwik|Lurpak|Łaciate:laciat|Łowicz|Magnesia|Magnum:magn|Maeva|M Milc:m milc|Mars|Melvit|Mentos|Milka|Milky Way|Mlekovita|Mleczna Dolina:mleczarnia dol|Monster|Monte|Morliny:morl|Müller:muller|Naturalsi|Nestlé:nest[l ]|Nick’s:nicks |Nick’s:nic |Nimm2|Olewnik|Orbit|Oshee|Oven Baked:oven bak|Pan Ducado|Pepsi|Pilos|Milbona|Mleczna Dolina|Vemondo|Snack Day|Persil|Perwoll|Piątnica:piat|Plusssz:plus+z|President|Princessa|Prince Polo|Pringles|Prymat|Real Thai|Proste Historie:pros(?:te)? his[a-z]*|Freshline|Ekołukta|Novelle|Finish|Pudliszki:pudl|Queen|Rama|Red Bull:red ?bull|Regina|Robico|Rycki|Sante|Sawi|Schogetten:schoget|Schweppes:schw|Sierpc|Skittles:skitt|Snickers|Sokołów|Sprite|Szamamm|Tao Tao|Tarczyński:tarcz|Tesori|Tic Tac|Tiger|Toffifee|True Dates|Twix|Tymbark:tymb|Valio|Velvet|Virtu|Vitanella:vitan|Wedel|Werther’s:werther|Winiary|Winterfresh|Wital|Włocławek:wlocl|Yopro:yo ?pr ?o|Zott|Żywiec:zywiec(?!k)|Wysoka Grzęda:wysoka grz|4Move:4 move|Nestea|Isoactive:iso ?active|Mirinda|Felce Azzurra|Neptun|Papita|M&M’s:m m (?!i)|M&M’s:mm |Milla|Basia:basia|Diamant|7 Days'.split('|').map(b => { const [n, k] = b.split(/:(.*)/); return [n, new RegExp('(?<= )(?:' + (k || flat(n).replace(/[^a-z0-9]+/g, ' ').trim()) + ')(?:(?<=[a-z])[a-z]*)?')]; });
  // skróty odmian i smaków → pełne słowo; puste słowo znaczy „pomiń”
  const WORDS = `truskawka: trus*|tru|strawb*
wanilia: wan*|vanil*
malina: mal|malin*|raspb*
czekolada: czek*|cze
borówka: bor|borow*
jagoda: jagod*
brzoskwinia: brzo*|peach*|brz
mango: mang*|man
marakuja: mar|marak*|mara|marac*
kiwi: kiw*
wiśnia: wis|wisni*
karmel: karm*|kar
kokos: koko*
pistacja: pist*
orzech: orz|orze*|nuss*
masło orzechowe: peanut*
cytryna: cyt*|citr*|lemon*
pomarańcza: pomar*|oran*
jabłko: jab*
banan: ban|bana*
ananas: anan*
limonka: limo*
mięta: miet*|mint*
arbuz: arbuz*
porzeczka: porzecz*
naturalny: natur*|nat
zero: zero|zer
light: ligh*|lekk*
bez laktozy: lak|lakt*|laktoz*|bezlaktozy|lacf*
bez cukru: cukr*|cukry
chudy: chud*|chu
półtłusty: poltl*
tłusty: tlus*
wysokobiałkowy: wysok*|prot*|pro|high|hp|hig|hipro*|bialk*
wędzony: wedz*
pieczony: piecz|pieczon*
gotowany: gotow*|got|parz*
kurczak: kurcz*|kurc|kur|zkurcz*|zkur
indyk: ind*|zind*
drobiowy: drob|drobiow*
owsiany: ows*
migdałowy: mig*
ryżowy: ryz*
owoce leśne: les|lesn*
gorzka: gorz*
orzech laskowy: hazeln*
grejpfrut: grap*|grej*
nektarynka: nek|nekt*
cebula: ceb|cebul*
żurawina: zuraw*
bazylia: bazyl*
pieprz: pieprzem|pieprzow*
cynamon: cyn|cyna*
tropikalny: tropic*|tropik*
wieloowocowy: mult|multi*
czarny: czarn*|cerny
ciasteczko: cias|ciastecz*
klasyczny: klasyk|classic*
intense: int|intens*
original: orig*
sernikowy: sernik*|serniczek
bezkofeinowy: bezkof*
saszetka: sasz*|pouch
pełnoziarnisty: pel|peln*|pelno*
wieloziarnisty: wiel
gryczany: grycz*
jaglany: jagl*
spirytusowy: spiryt*
kukurydziany: kukurydzian*|kuk|kukur
marchew: marchw*
biały: bial|biala*|biale*|bialy|bia
czerwony: czer|czerw*
żółty: zolt*|zol
zielony: ziel|zielon*
jasny: jasn*
ciemny: ciem*
bezpestkowy: bezp*|bezpes*
bez skóry: skor*|skory
marynowany: maryn*
plastry: plas|plast*|plastry
wiórki: wior*
sojowy: soj*
grecki: greck*
wiejski: wiejsk*|wiej
mrożony: mroz*
pomidor: pomid*
czosnek: czos*|czosn*
klinek: klin*|gklin*
kostka: kost*|gkost*
UHT: uht*|uhtmlek*
świeże: swiez*
bio: bio|kbio
wołowy: wol|wolow*
natka: natk*|nac
korzeń: korz*
rukola: rukol*|rucol*
roszponka: roszpon*
lodowa: lodo*
rzymska: rzym*
atlantycki: atl*
filet: fil|file|filet*
polędwica: poled*
sznycel: szny*
medaliony: medal*
ćwiartka: cw|cwiart*
królewski: krol*
tylżycki: tylz*
krojone: kroj*
koncentrat: konc|koncent*
ściółkowe: sciol*
ziołowy: ziol*
miodowy: miod*
wielozbożowy: wielozi*|wielozb*
: bez|b|c|z|ze|zero0|wk|kee|sz|own|sos|sosie|extr|namm|nam|gv|fan|pack|zserem|activ|iso|isoto|izot*|izoton*|pszenn*|nadz|nadzien*|i|o|do|w|na|a|and|to|go|dla|luz|kg|szt*|opak*|opa|vf|vac|kw|ie|wg|pol|polsk*|polska|mix|g|gn|ml|l|x|tb|tab|kap|smaku|owoc|pet|lpet|pus|pusz*|lpus*|mytav*|myty|myta|mytyvf|nowy|spozywcz*|deserow*|sztuka|premium|kcal|anty|poj|pak|peczek|pecz*|cm|cukru|slon|slony|slona|sl|amer*|piers|piersi|pier|xxl|myte|paczka|mega|jaja|wyborze|laskow*|kraina|krain|kra|zdrowia|dr|klasyczn*|klasycz|klasy|klas|p`.split('\n').map(l => { const i = l.indexOf(':'); return [l.slice(0, i), new RegExp('^(?:' + l.slice(i + 1).trim().replace(/\*/g, '[a-z]*') + ')$')]; });
  const FORMS = new Set(WORDS.map(w => w[0]).filter(w => /[yi]$/.test(w) && !/ |^kiwi$|skóry|laktozy/.test(w)));
  // wyrażenia z kilku słów, sprawdzane przed pojedynczymi; trzecie pole ogranicza je do rodzaju
  const PH = [[/ (?:ora|oran|oranz\w*) (?:cz|cze|czerw\w*) /, 'oranżada czerwona'], [/ (?:ora|oran|oranz\w*) (?:b|bia|bial\w*) /, 'oranżada biała'], [/ (?:kw|kwa\w+) jab\w* /, 'kwaśne jabłko'], [/ (?:sl|slo|slon\w*) kar\w* /, 'słony karmel'], [/ peanut butter /, 'masło orzechowe'], [/ orz\w* lask\w* /, 'orzech laskowy'], [/ war? rad\w* /, 'Warka Radler'], [/ gr\w* po\w* /, 'grejpfrut pomarańcza', /piwo/], [/ nie mleko /, 'nie-mleko'], [/ bar /, 'barista', /roślinny/], [/ bari\w* /, 'barista'], [/ niesl\w* /, 'niesłodzony'], [/ sl(?:odz\w*)? /, 'słodzony', /roślinny/],
    [/ man /, 'manna', /^kasza/], [/ mar /, 'marchew', /kapusta/], [/ sos\w* wl\w* /, 'w sosie własnym'], [/ w?ol /, 'w oleju', /tuńczyk/], [/ (?:mag|magn\w*) /, 'magnez', /izoton/], [/ vit /, 'witaminy', /izoton|roślinny/], [/ (?:lem|lemon\w*) /, 'lemoniada', /izoton/], [/ vitamin water /, 'vitamin water'], [/ bia\w* czek\w* /, 'biała czekolada'], [/ bial slon /, 'wysokobiałkowy', /baton/], [/ ko wan\w* /, 'kokos wanilia'], [/ ba tcar nug /, 'karmel nugat'], [/ warz na pat /, 'warzywa na patelnię'], [/ kokt gal\w* /, 'koktajlowe gałązka'], [/ low carb /, 'low carb'], [/ szpar\w* /, 'szparagowa', /fasolka/], [/ papr\w* /, 'papryczkowe', /pomidory/], [/ mlekswiez /, 'świeże'], [/ zero zero /, 'zero']];
  // te puszki są w sprzedaży tylko w jednej wielkości, a sklepy często jej nie drukują
  const CAN = { Dzik: 500, Monster: 500 }, LAST = /^(zero|light|bez cukru|bez laktozy)$/;
  const ADJ = { malina: 'malinowe', truskawka: 'truskawkowe' };
  const GEN = /^(jog|jogurt|napoj|nap|gaz|gazow\w*|ener\w*|ene|en|enr|ser|mle|mlek|mleko|kis|kisi|kisiel|her|herb|szy|szyn|pit|pitny|kan|bat|baton|bato|wafel|czek)$/;
  const strip = n => { for (const [r, b] of OWN) if (r.test(n)) { const x = n.replace(r, '').replace(/^[.\s-]+/, ''); if (/[a-ząćęłńóśźż]{2}/i.test(x)) return [b, x]; } return ['', n]; };
  const cut = n => String(n).replace(/A2\s?A2?/g, 'A2 ').replace(/([Mm])ix(?=\d)/g, '$1ix ').replace(/([a-ząćęłńóśźż])x(\d)/g, '$1 x$2').replace(/RED(?=[a-z])/g, 'RED ').replace(/Z(?=serem|pieprzem|ziarnami|indyk|kurcz)/gi, 'Z ').replace(/([A-ZĄĆĘŁŃÓŚŹŻ]{2})z([A-ZĄĆĘŁŃÓŚŹŻ])/g, '$1 Z $2').replace(/([a-ząćęłńóśźż])([ZWIOB])([A-ZĄĆĘŁŃÓŚŹŻ][a-ząćęłńóśźż])/g, '$1 $2 $3').replace(/([a-ząćęłńóśźż])([A-ZĄĆĘŁŃÓŚŹŻ])/g, '$1 $2').replace(/([A-ZĄĆĘŁŃÓŚŹŻ]{2,})([A-ZĄĆĘŁŃÓŚŹŻ][a-ząćęłńóśźż])/g, '$1 $2').replace(/([A-Za-zĄĆĘŁŃÓŚŹŻąćęłńóśźż])(\d)/g, '$1 $2').replace(/(\d)([A-Za-zĄĆĘŁŃÓŚŹŻąćęłńóśźż])/g, '$1 $2'), split = n => ' ' + flat(cut(n)).replace(/yo pro/g, 'yopro').replace(/[^a-z0-9%]+/g, ' ').trim() + ' ';
  const best = (L, s) => { let b = null; for (const [t, r] of L) { const m = r.exec(s); if (m && (!b || m.index < b[1] || m.index === b[1] && m[0].length > b[2])) b = [t, m.index, m[0].length]; } return b?.[0] || ''; };
  const wet = t => /napój|cola|ice tea|woda|sok|piwo|cydr|wino|mleko|kefir|pitny|ocet|oliwa|maślanka|płyn|środki do prania/.test(t);
  // wielkość z nazwy: „750g”, „6x0,5l”, a także bez jednostki, jak „…330” albo „…0,75”
  const U = { kg: [1000, 'g'], dag: [10, 'g'], g: [1, 'g'], ml: [1, 'ml'], cl: [10, 'ml'], l: [1000, 'ml'], szt: [1, 'szt'], tb: [1, 'szt'] };
  function size(n, t = '') {
    let m2; const x = flat(n).replace(/a2 ?a2?/g, ' ').replace(/\d+(?:[.,]\d+)? ?(?:%|kcal)/g, ' '), m = [...x.matchAll(/(?:(\d{1,2})\s*[x*]\s*)?(\d+(?:[.,]\d+)?)\s*(kg|dag|g|ml|cl|l|szt|tb)(?=n?\b|pus|pet|p\b|kline|kost)/g)].at(-1);
    if (t === 'herbata' && (m2 = x.match(/x ?(\d\d)\b|(\d\d) ?x|(\d+) ?t(?:b|or)?/))) return [+(m2[1] || m2[2] || m2[3]), 'szt'];
    if (m) { const f = U[m[3]], k = (+m[1] || 1) * +m[2].replace(',', '.') * f[0]; return k > 0 ? [Math.round(k), f[1]] : null; }
    if (t === 'jajka' && (m2 = x.match(/\bl? ?(6|10|15|20|30)\b|l(10)\b/))) return [+(m2[1] || m2[2]), 'szt'];
    if (/luz|\bkg\b/.test(x)) return null;
    if (wet(t) && (m2 = x.match(/(?:^|[^\d,.])([012][.,]\d{1,2})(?!\d)/))) return [Math.round(+m2[1].replace(',', '.') * 1000), 'ml'];
    if (t === 'przyprawy' && (m2 = x.match(/[a-z] ?(\d{1,2})$/))) return [+m2[1], 'g'];
    return (m2 = x.match(/(?:^|[^\d,.])([1-9]\d{2})(?:[-/ .]*| ?-\d{3})$/)) ? [+m2[1], wet(t) ? 'ml' : 'g'] : null;
  }
  let m2;
  const memo = new Map();
  // wszystko, co da się wyczytać z nazwy: { t: rodzaj, m: marka, w: [słowa], r, j }
  // nazwy ofert, w których słowo z jedzenia nic nie znaczy (karma z łososiem, krem do twarzy); ustawia je aplikacja
  let MUTE = new Set(); const mk = n => flat(n).replace(/[^a-z0-9]+/g, ' ').trim(), mute = q => { MUTE = new Set([...q].map(mk)); }, muted = n => MUTE.size > 0 && MUTE.has(mk(n)), kindT = t => KIND[t] || '';
  const read = n => muted(n) ? { t: '', m: '', w: [], v: [], r: null, j: '' } : read0(n), type0 = n => read0(n).t;
  function read0(n) {
    n = String(n); let o = memo.get(n); if (o) return o;
    const [own, rest] = strip(n); let s = split(rest); let t = nameless(n) ? '' : best(R, s) || best(W, s); const z = size(n, t), pct = [...flat(rest).matchAll(t === 'mleko' ? /(\d+(?:[.,]\d+)?) ?%|((?:0,5|1,5|3,2|3,5|3,8|3,9))(?!\d| ?m?l)/g : /(\d+(?:[.,]\d+)?) ?%/g)].map(x => (x[1] || x[2]).replace(',', '.') + '%').filter(x => t.startsWith('mleko') || t === 'śmietana' || t === 'ocet' || t === 'czekolada');
    // cienko krojony filet w małym opakowaniu to wędlina
    if (/^(kurczak|indyk)$/.test(t) && z?.[1] === 'g' && z[0] <= 200) { if (!/skrzyd/.test(s)) t = 'wędlina drobiowa'; }
    const br = BRANDS.find(([, r]) => r.test(s)), m = br?.[0] || own; if (br) s = s.replace(br[1], ' ').replace(/ +/g, ' ');
    const tw = flat(t).split(/[^a-z]+/).filter(x => x.length > 2), w = new Map(pct.map(x => [x, x])), raw = {}, sweet = t === 'pomidory'; for (const [re, v, only] of PH) if ((!only || only.test(t)) && re.test(s)) { w.set(flat(v), v); s = s.replace(re, ' '); }
    for (const x of cut(rest).split(/[^\p{L}\d%]+/u)) raw[flat(x)] = x.toLowerCase();
    for (const x of s.trim().split(/\s+/)) {
      if (!/^[a-z]+$/.test(x) || GEN.test(x) || tw.some(y => x.length > 2 && (y.startsWith(x) || x.startsWith(y.slice(0, 4))))) continue;
      if (t === 'opakowanie' || t === 'bataty') continue; const f = WORDS.find(([, r]) => r.test(x)); if (!(f ? f[0] : x.length > 1)) continue;
      const v = f ? sweet && ADJ[f[0]] || f[0] : raw[x] || x; if (f && f[0].length > 3 && flat(t).startsWith(flat(v))) continue; w.set(flat(v), v);
    }
    const can = !z && t === 'napój energetyczny' && CAN[m] ? [CAN[m], 'ml'] : z, v = [...w.values()];
    o = { t, m, w: [...w.keys()].sort(), v: [...v.filter(x => !LAST.test(x)), ...v.filter(x => LAST.test(x))], ...(can ? { r: can[0], j: can[1] } : {}) }; memo.set(n, o); return o;
  }
  const type = n => read(n).t, kindOf = n => KIND[type(n)] || '';
  // „czerwony” → „czerwona” papryka, „czerwone” jabłka
  const agree = (v, t, w) => { const e = t === 'przyprawy' ? '' : t === 'warzywa i owoce z puszki' ? (/fasola|papryka|kukurydza/.test(w) ? 'a' : 'e') : /^(winogrona|jabłka|jajka)/.test(t) ? 'e' : /(ew|a)$/.test(t = t.split(' ')[0]) ? 'a' : /[oiye]$/.test(t) ? 'e' : ''; return !e || !FORMS.has(v) ? v : /[kg]i$/.test(v) ? v.slice(0, -1) + (e === 'a' ? 'a' : 'ie') : v.slice(0, -1) + e; };
  // czytelna nazwa: „Skyr Piątnica, wanilia, 450 g”
  const label = n => { const o = read(n); if (!o.t) return n; const z = o.r ? o.j === 'szt' ? o.r + ' szt.' : o.r >= 1000 ? String(o.r / 1000).replace('.', ',') + (o.j === 'g' ? ' kg' : ' l') : `${o.r} ${o.j}` : ''; return [o.t[0].toUpperCase() + o.t.slice(1) + (o.m ? ' ' + o.m : ''), o.v.map(v => agree(v, o.t, o.v.join()).replace('.', ',')).join(' '), z].filter(Boolean).join(', '); };
  // jedzenie i picie zawsze idzie do kategorii spożywczej, więc o nie nie trzeba pytać AI; alkohol bywa poza planem
  const food = n => { const t = type(n); return !!t && !['inne', 'chemia i kosmetyki', 'zwierzęta', 'alkohol', 'ubrania i dodatki', 'dom i ogród', 'zdrowie i suplementy'].includes(KIND[t]); };
  // sprzęt: tylko rozpoznanie, nazwa zostaje taka, jaką podał sklep
  const TECH = /sluchawk|smartfon|iphone|\bgalaxy (a|s|z|m|tab|watch|buds)|redmi|laptop|macbook|notebook|\btablet(?!k)|\bipad|smartwatch|smartband|apple watch|airpods|airtag|power ?bank|ladowark|\bkab(el|la) |\busb\b|hdmi|klawiatur|myszk|mysz (bezp|gam|kom|opt|log|raz)|\bmonitor (\d|led|lcd|gam|dell|lg|sam|aoc)|telewizor|smart tv|glosnik|soundbar|pendrive|\bdysk (ssd|hdd|zew|prz)|\bssd\b|karta (pamie|graf|micro)|\brouter|\bkonsol|playstation|\bps5\b|\bxbox|nintendo|drukark[ai] |\btoner|\bkamer[ak]|aparat (fot|cyf)|obiektyw|\bdron\b|chromecast|odkurzacz|ekspres (do kaw|cis)|air ?fryer|frytkownic|czajnik el|suszark[ai] do wlos|prostownic|golark|szczoteczka (son|ele)|\bblender|\bmikser|robot (kuch|sprz|odk)|mikrofal|\bzelazko|\blodowka|\bpralka|\bzmywarka|szklo hart|smart ?plug/, NOTECH = /worki|wklad|tablet(k|e)|kapsulk|zabawk|chusteczk|papier/;
  const tech = n => { const s = String(n || '').toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/[\u0300-\u036f]/g, ''); return TECH.test(s) && !NOTECH.test(s) && !food(n); };
  // zakupy z internetu: długie nazwy ofert. Wygrywa pierwszy dział, którego słowo pasuje; bez trafienia pusto
  const NET = [
    ['sport i auto', /do samochod|samochodu|\bbiezni[aei]\b/],
    ['ubrania i dodatki', /rekawy kompres/],
    ['słodycze i przekąski', /krakers|taralli|precel|frulove|vegelove|corn cake|kalendarz adw/],
    ['gotowe jedzenie', /kurczak w sosie|fasolka w sosie/],
    ['dom i ogród', /stolik|ochronne|peltor|\bfiltr|wklad filtr|wloknin|odkamieniacz|sadzonk|ziemia |obornik|nasiona traw|\btraw[ay]|trawnik|maczka baz|malarsk|siatka scier|nasadek|nasadki|szpachl|grunt|dulux|farba|impregnat|retusz|paneli mebli|do gotowania|krzemionk|worki do odk|dywan|nawiewnik/],
    ['zwierzęta', /\b(psa|psy|psow|psie|pies|kota|koty|kotow|cats?|dog)\b|orijen|vet ?expert|vetfood|animonda|rocco|4vets|renalvet|hepatiale|dentidog|orozyme|hippovet|nefroloxan|porus one|over zoo|gryzak|holista|karma /],
    ['jedzenie', /\bbaton|protein bar|czekolad|musli|ciastk|\bkaw[ay] ziar|kawa |cukierk|zelki/],
    ['elektronika', /power ?bank|\bepos\b|listwa zasil|przejsciowk|adapter (hdmi|usb|siec)|stacja dok|dyskow|plyta glowna|karta graf|procesor|displayport|\bkvm\b|webcam|\betui|smarttag|tp-link|lamp(k)?a .*monitor|uchwyt do monitora|gofrownic|osuszacz|oczyszczacz pow|irygator|ekspresu|monitor skladu|galaxy watch|qoltec|logitech|oclean|elektryczna szczot|universalbrush|kierownica do gier|sluchawk|toster|opiekacz|suszark[ai] do wlos|prostownic|golark/],
    ['chemia i kosmetyki', /szampon|pasta do|do wlosow|wlosy|\bkrem|serum|zel do (myc|zmy|twarz)|balsam(?!ic)|mydlo|persil|\bplyn|\bprania|vanish|somat|prezerwatyw|cerko|pharmaceris|bioderma|uriage|nacomi|cetaphil|dapper|pomada|wcierka|woda (toal|termal|po gol|perf)|perfum|sciere?cz|scierka|scrub daddy|gabk|sidolux|ordinary|geek & gorg|karseell|fanola|emulsj|odplam|izopropanol|mellerud|derma ?(roller|stamp)|sol morsk|solo? morsk|\bblizny|filtrem spf|spf \d|do czyszczenia (kab|pow|kuch)|dezodorant|maszynk/],
    ['zdrowie i suplementy', /tablet(ek|ki)|kaps|\btabl\b|syrop|pastyl|witamin|magnez|omega|kolagen|kreatyn|creatine|elektrolit|electro|izoton|isoton|isoactive|activlab|aliness|\bkfd\b|zatoxin|gastrotuss|garda ?max|gardlo|gardla|inhalac|esoxx|schonkost|glyci|citrul|konkret |\bsis go|presoterap|drenaz|kompres|ortoped|poduszka pod szyje|dextro|dekstroz|olej ryb|siarka org|cisnieniomierz|termometr/],
    ['ubrania i dodatki', /koszul(?!k[iaę]? na)|swet(e)?r|\bdres(y|ow|\b)|majtk|pizam|trampk|sandal|sukienk|rajstop|skarpet|bokser|spodenk|spodni|shirt|\btank\b|bluza|kurtk|kapelusz|kaszkiet|czapk|szalik|okulary|wkladki|zapietk|klapki|kapcie|sneaker|obuwi|\bbuty|\bpasek|bizuteri|plecak|portfel|rekawic/],
    ['sport i auto', /rower|detk|wentyl|\bopon|\bkask|blotnik|ciezar|samochod|wycieraczk|poler|autosol|hydro flask|\bsaun|hantl|mata do/],
    ['hobby i zabawki', /maskotk|montessori|bal maskowy|puzzle|\blego|squishmallow|zabawk|\bdna\b/],
    ['rozrywka', /gra (pc|na pc|ps[45]|xbox|switch)|klucz aktyw|skyshowtime|netflix|spotify|hbo max|disney\+|\bbilet|multikin|kino(wy|we)?\b|koncert|playstation (plus|store)/],
    ['gry planszowe', /planszow|\bgr[ay] karcian|cudow swiata|\bcatan|\bdixit|carcassonne|splendor|monopoly|scrabble|\buno\b|\bgra\b/],
    ['książki', /ksiazk|sapkowski|e-?book|audiobook|komiks|\bpowiesc/],
    ['jedzenie', /yerba|miod|oliw[ay] |makaron|spaghetti|ciast|platki ows|kasza|kaszk|nasiona chia|orzech|\bsok\b|\bmaka |skrobia|cukier|ksylitol|erytrytol|pesto|krakers|ptasie|mleczko|\bocet|kurczak|fasol|komosa|ryz |siemie|len miel|kwasek|sol himal|soda ocz|frulove|vegelove|napoj|daktyl|kakao|panettone|pnettone|precelk|brownie|proteinow|rokitnik|kiszon|herbat|przypraw/],
    ['dom i ogród', /plytka|stelaz|siamp|zawor|\bmop|vileda|teleskop|bateria kuch|\bkran\b|prysznic|dafi|dzban|haczyk|gladz|mdf|tasma|szczotka|moskitier|recznik|kubek|patelni|garnek|butelka|kosz na|pojemnik|worki|workow|wentylator|poduszk|do spania|na oczy|na sen|sruby|sedes|welna stal|aerator|marker|pisak|lampa|lampk|wieszak|suszarka na|mocowania|ikea|zaslon|firan|posciel|koldr|narzedz|wiertar|epsom/]
  ];
  const net = n => { const s = flat(String(n || '')); if (/^kaucja/.test(s)) return ''; if (tech(n) && !NET.find(q => q[0] === 'dom i ogród')[1].test(s) && !NET[0][1].test(s)) return 'elektronika'; const f = NET.find(([, re]) => re.test(s)); return f ? f[0] === 'jedzenie' ? ((k => /nasiona|\bchia|\blen |skrobia|\bmaka |yerba|fasol|miod|\bdania?\b/.test(s) ? 'suche i przyprawy' : k && !/^(inne|chemia|zwierz|zdrow|dom|ubran)/.test(k) ? k : 'suche i przyprawy')(kindOf(n))) : f[0] : food(n) ? kindOf(n) : ''; };
  // Kaufland dopisuje wagę do nazwy („Banany kg 0,910 KG”), a czasem zostaje z niej sama waga
  const nameless = n => /^Na wagę[:,]|^\s*\d{1,3}(?:[.,\s]\d{3})?\s*(?:kg|g|ml|l|szt)\s*$/i.test(n);
  function line(l) {
    const n = String(l?.n || ''), a = n.match(/^(.*?)\s*(\d{1,2}[.,]\d{3}) ?kg$/i), b = !a && n.match(/^(.+?)\s+(\d{1,2}) ?[*x×] ?\d+[.,]\d\d$/); if (!a && !b) return l;
    if (b) return { ...l, n: b[1], q: +b[2] };
    return { ...l, n: a[1] || 'Na wagę' + (/^(mięso|warzywa)/.test(l.k || '') ? ': ' + l.k : ', bez nazwy'), q: +a[2].replace(',', '.') || l.q };
  }

  // ---------- nazwa na paragonie: „K-SMSznycleZKurc250g” → „Sznycle z kurczaka” ----------
  // Rozwijam skróty słowo po słowie, w kolejności z kasy. Słowo pełne zostaje, ucięte dostaje końcówkę ze słownika.
  // rzeczowniki: słowo, rodzaj (m, f, n, p = liczba mnoga), dopełniacz po „z”
  const NN = `sznycle p|sznycel m|filet m filetu|filety p|pierś f piersi|piersi p|polędwica f polędwicy|polędwiczki p|medaliony p|roladki p|udko n|udziec m udźca|ćwiartka f|skrzydełka p|schab m|karkówka f|boczek m boczku|szynka f szynki|kiełbasa f|kiełbaski p|kabanosy p|kabanos m|parówki p|pasztet m|pasztecik m|krajanka f|polędwiczka f polędwiczki|szyneczka f|mortadela f|indyk m indyka|mielone n|mięso n|stek m|steki p|mostek m|żebro n|wątróbka f|burger m|hamburger m|klopsiki p|flaki p|tuńczyk m tuńczyka|łosoś m łososia|dorsz m dorsza|śledź m|pstrąg m
mleko n mleka|masło n|maślanka f|śmietana f|śmietanka f|kefir m|jogurt m|skyr m|serek m|ser m sera|twaróg m twarogu|twarożek m|mozzarella f|burrata f|mascarpone n|gorgonzola f|jajka p|jaja p|budyń m|kisiel m|pudding m|mus m|deser m|shake m
chleb m|bułka f|bułki p|bułeczki p|bagietka f|bajgiel m|babka f|rurka f|pączki p|kajzerka f|ciabatta f|grahamka f|tost m|tortilla f|sucharki p|grzanki p|drożdżówka f|rogal m
napój m|sok m|cola f|oranżada f|lemoniada f|woda f|herbata f|kawa f|piwo n|cydr m|wino n|posiłek m
makaron m|ryż m|kasza f|kaszka f|mąka f|płatki p|otręby p|musli n|granola f|kluski p|knedle p|pierogi p|krokiety p|pizza f|zapiekanka f|żurek m|zupa f|sos m|ketchup m|musztarda f|majonez m|dżem m|powidła p|koncentrat m|passata f|bulion m|tuńczyk m|przyprawa f|pieprz m|cukier m|kwasek m|proszek m|soda f|żelatyna f|galaretka f|oliwa f|olej m|oliwki p|ocet m|pesto n|hummus m|frytki p|talarki p|kanapka f|surówka f|sałatka f|kotlet m
czekolada f|baton m|wafel m|wafle p|wafelek m|ciastka p|ciastko n|ciasto n|antybaton m|biszkopty p|biszkopt m|herbatniki p|pralinki p|cukierki p|draże p|drażetki p|żelki p|lizak m|krówki p|krówka f|gumy p|lody p|chipsy p|chrupki p|kabanoski p|prażynki p|paluszki p|krakersy p|kulki p|daktyle p|orzechy p|orzech m|rodzynki p|pancakes p
banan m banana|banany p|jabłko n jabłka|jabłka p|gruszka f|borówka f|borówki p|truskawki p truskawek|truskawka f|maliny p malin|malina f|wiśnie p wiśni|winogrono n|winogrona p|brzoskwinia f|nektarynka f|śliwka f|cytryna f|cytryny p|grejpfrut m|pomarańcze p|mandarynki p|mandarynka f|arbuz m|mango n|pomelo n|melon m|ananas m|awokado n|granat m|imbir m|cukinia f|bakłażan m|dynia f|kalarepa f|burak m|buraki p|bataty p|szczypiorek m|cykoria f|brukselka f|figa f|pomidor m pomidora|pomidory p pomidorów|ogórek m ogórka|ogórki p|papryka f papryki|sałata f|mieszanka f|szpinak m szpinaku|rukola f|roszponka f|jarmuż m|cebula f cebuli|cebulka f|czosnek m czosnku|marchew f marchwi|pietruszka f pietruszki|seler m|ziemniaki p ziemniaków|ziemniak m|brokuł m|kalafior m|kapusta f|szparagi p|fasola f|fasolka f|kukurydza f|pieczarki p|grzyby p|rzodkiewka f|kiełki p|koperek m|koper m|bazylia f|zioła p ziół|włoszczyzna f
papier m|ręcznik m|płyn m|tabletki p|kapsułki p|torba f|folia f|elektrolity p|ziele n|żel m|tulipany p|kosz m`.split(/[|\n]/).map(x => { const [w, g, d] = x.trim().split(' '); return [flat(w), w, g, d || '']; });
  // przymiotniki w rodzaju męskim, końcówkę dobieram do rzeczownika
  const AA = 'proteinowy|wysokobiałkowy|naturalny|chudy|półtłusty|tłusty|klasyczny|klarowny|wędzony|pieczony|gotowany|parzony|suszony|mrożony|marynowany|kiszony|konserwowy|krojony|mielony|drobiowy|wieprzowy|wołowy|wiejski|domowy|krakowski|królewski|żywiecki|rycerski|tylżycki|sopocki|śląski|grecki|włoski|hiszpański|norweski|atlantycki|azjatycki|amerykański|mołdawski|polski|zielony|czerwony|żółty|biały|czarny|jasny|ciemny|słodki|gorzki|słony|kwaśny|ostry|pikantny|łagodny|młody|świeży|myty|niemyty|pełnoziarnisty|wieloziarnisty|wielozbożowy|orkiszowy|razowy|żytni|pszenny|ziemniaczany|kukurydziany|ryżowy|ryżowo|jaglany|gryczany|owsiany|sojowy|migdałowy|mleczny|śmietankowy|maślany|ziołowy|czosnkowy|miodowy|spirytusowy|winny|kakaowy|pitny|energetyczny|gazowany|izotoniczny|roślinny|wegański|bezpestkowy|papryczkowy|koktajlowy|gruntowy|szklarniowy|rzymski|lodowy|piżmowy|szparagowy|natkowy|korzeniowy|deserowy|instant|wielosmakowy|tropikalny|sernikowy|papierowy|toaletowy|foliowy|aluminiowy|marynowany|uniwersalny|bezkofeinowy|granulowany|zagęszczony|topiony|pleśniowy|solony|niesłodzony|słodzony|intensywny|oryginalny|delikatny|podwójny|firmowy|ściółkowy|górski|błyskawiczny|cienki|staropolski|kaszubski|sarepski|rosyjski|jerozolimski|kremski|czeski|kielecki|angielski|orientalny|warzywny|owocowy|serowy|wielkopolski|górnolotny|rybny|surowy|zimowy|meksykański|parmeński|poznański|mrągowski|węgierski|solankowy|mieszany|ciasteczkowy|miętowo'.split('|').map(w => [flat(w), w]);
  // smaki: rzeczownik i przymiotnik; jeden smak to „skyr waniliowy”, dwa to „skyr mango-marakuja”
  const FF = 'truskawka truskawkowy|wanilia waniliowy|malina malinowy|czekolada czekoladowy|borówka borówkowy|jagoda jagodowy|brzoskwinia brzoskwiniowy|mango|marakuja|kiwi|wiśnia wiśniowy|karmel karmelowy|kokos kokosowy|pistacja pistacjowy|orzech orzechowy|cytryna cytrynowy|pomarańcza pomarańczowy|jabłko jabłkowy|banan bananowy|ananas ananasowy|limonka limonkowy|mięta miętowy|arbuz arbuzowy|porzeczka porzeczkowy|grejpfrut grejpfrutowy|nektarynka nektarynkowy|cynamon cynamonowy|żurawina żurawinowy|kakao kakaowy|kawa kawowy|granat|guawa|melisa|rumianek|poziomka poziomkowy|morela morelowy|gruszka gruszkowy|śliwka śliwkowy|rooibos|pomelo|tofi|chia|yuzu|kwaśne jabłko|słony karmel|biała czekolada|masło orzechowe|orzech laskowy|ciasteczko ciasteczkowy|owoce leśne'.split('|').map(x => { const i = x.lastIndexOf(' '), a = i > 0 ? x.slice(i + 1) : '', two = i > 0 && /^(kwaśne|słony|biała|masło|orzech laskowy|owoce)/.test(x) && x !== 'orzech orzechowy'; return two || i < 0 ? [flat(x), x, ''] : [flat(x.slice(0, i)), x.slice(0, i), a]; });
  // mięso po „z”, a bez „z” dopisuję je sam: „FiletKurcz” → „Filet z kurczaka”
  const MM = [['kurczak', 'kurczaka'], ['indyk', 'indyka'], ['kaczka', 'kaczki'], ['ges', 'gęsi']];
  // skróty, których nie da się dokończyć samą końcówką
  const AL = Object.fromEntries(`nap=napój|napoj=napój|gaz=gazowany|gazow=gazowany|ener=energetyczny|en=energetyczny|ene=energetyczny|enr=energetyczny|eneg=energetyczny|energ=energetyczny|energy=energetyczny|enegetyk=energetyczny|prot=proteinowy|prote=proteinowy|proteiny=proteinowy|proteina=proteinowy|protein=proteinowy|protei=proteinowy|pro=proteinowy|hp=wysokobiałkowy|hig=wysokobiałkowy|hipro=wysokobiałkowy|high=wysokobiałkowy|wysok=wysokobiałkowy|wysoko=wysokobiałkowy|bialk=|bialko=|jog=jogurt|jogu=jogurt|jogur=jogurt|pit=pitny|mus=mus|pud=pudding|kan=kanapka|mak=makaron|makar=makaron|maka=mąka|kasz=kasza|kas=kasza|ryz=ryż|sos=sos|ser=ser|se=serek|serek=serek|mlek=mleko|mle=mleczny|mlec=mleczny|mlecz=mleczny|twar=twaróg|twaroj=twaróg|twarog=twaróg|twa=twaróg|smiet=śmietankowy|smieta=śmietankowy|smi=śmietankowy|szyn=szynka|szy=szynka|szynka=szynka|szyneczka=szyneczka|poled=polędwica|poledw=polędwica|pole=polędwica|fil=filet|file=filet|pier=pierś|piers=piersi|kiel=kiełbasa|kielb=kiełbasa|kab=kabanosy|kabanz=kabanosy z|parow=parówki|paro=parówki|par=parzony|parz=parzony|piecz=pieczony|piecze=pieczony|pie=pieczony|got=gotowany|goto=gotowany|wedz=wędzony|wedzo=wędzony|wed=wędzony|drob=drobiowy|miel=mielone|mielon=mielone|m=mięso|mie=mięso|mies=mięso|kotl=mielone|kot=mielone|wol=wołowy|wolw=wołowy|kr=krojony|wat=wątróbka|watrob=wątróbka|losos=łosoś|dor=dorsz|tun=tuńczyk|tuncz=tuńczyk|tuna=tuńczyk|wlasn=własnym|wlas=własnym|wl=własnym|sosie=sosie|ol=oleju|bat=baton|bato=baton|ba=baton|waf=wafel|wafl=wafle|czek=czekolada|cze=czekolada|czeko=czekolada|czekol=czekolada|czk=czekolada|czkeolada=czekolada|cz=|choc=czekolada|chocol=czekolada|raspberry=malina|strawberry=truskawka|peach=brzoskwinia|orange=pomarańcza|orang=pomarańcza|lemon=cytryna|lem=lemoniada|vanilla=wanilia|vanil=wanilia|hazelnut=orzech laskowy|cherry=wiśnia|onion=cebula|mint=mięta|coconut=kokos|banana=banan|melona=melon|cuk=cukierki|cukie=cukierki|zel=żel|liz=lizak|lod=lody|her=herbata|herb=herbata|zie=zielona|zolt=żółty|zol=żółty|bia=biały|bial=biały|biala=biała|czer=czerwony|czerw=czerwony|ziel=zielony|cerny=ciemne|gorz=gorzki|gorzka=gorzki|slod=słodki|slodk=słodki|sl=słodzony|slon=słony|niesl=niesłodzony|kwas=kwaśny|kw=kwaśne|jab=jabłko|jabl=jabłko|jabb=jabłko|tru=truskawka|trus=truskawka|trusk=truskawka|trskawka=truskawka|wan=wanilia|wanil=wanilia|wani=wanilia|mal=malina|malin=malina|man=mango|mang=mango|mar=marakuja|mara=marakuja|marac=marakuja|maracuja=marakuja|marak=marakuja|marakuj=marakuja|brzo=brzoskwinia|brz=brzoskwinia|brzos=brzoskwinia|brzosk=brzoskwinia|bor=borówka|boro=borówka|borow=borówka|jag=jagoda|jagod=jagoda|pist=pistacja|pistacj=pistacja|pistacjo=pistacja|orz=orzech|orze=orzech|lask=laskowy|kar=karmel|karm=karmel|ko=kokos|koko=kokos|kok=kokos|anan=ananas|ana=ananas|cyt=cytryna|cytr=cytryna|citr=cytryna|cytry=cytryna|pomar=pomarańcza|pomaran=pomarańcza|pom=pomidor|pomid=pomidor|pomi=pomidor|ban=banan|bana=banan|wis=wiśnia|wi=wiśnia|nek=nektarynka|nekt=nektarynka|cyn=cynamon|cyna=cynamon|zur=żurawina|zuraw=żurawina|grap=grejpfrut|grapef=grejpfrut|grapefr=grejpfrut|grej=grejpfrut|limo=limonka|miet=mięta|miod=miodowy|mult=wieloowocowy|multi=wieloowocowy|les=leśne|lesn=leśne|owoc=owoce|owo=owoce|kiw=kiwi|poziomk=poziomka|jagodowa=jagodowa|natur=naturalny|nat=naturalny|natu=naturalny|natura=naturalny|chu=chudy|chud=chudy|polt=półtłusty|poltl=półtłusty|poltlu=półtłusty|lekk=light|ligh=light|lig=light|zer=zero|int=intense|orig=original|orzechow=orzechowy|klas=klasyczny|klasyk=klasyczny|klasycz=klasyczny|klasy=|classic=classic|krol=królewski|krak=krakowska|krako=krakowska|tylz=tylżycki|zyw=żywiecka|rom=rzymski|rzym=rzymski|rzy=rzymska|lodo=lodowa|miesz=mieszanka|mixsal=mieszanka sałat|salros=sałat z roszponką|salruk=sałat z rukolą|salat=sałat|saltm=sałat|malatmllis=sałat|roszp=roszponka|rosz=roszponka|ruk=rukola|szk=szklarniowy|grunt=gruntowy|sliwk=śliwkowy|paprycz=papryczkowy|papr=papryka|kokt=koktajlowy|gal=gałązka|wlkp=wielkopolskie|amery=amerykańska|amer=amerykańska|ameryk=amerykańska|mroz=mrożony|mro=mrożony|jasn=jasny|ciem=ciemny|bezp=bezpestkowy|bezpes=bezpestkowy|bezpest=bezpestkowy|win=winogrona|mla=młode|korz=korzeń|nac=natka|pecz=pęczek|pecze=pęczek|szpar=szparagowa|deser=|sciol=ściółkowe|wiel=wieloziarnista|peln=pełnoziarnisty|pelno=pełnoziarnisty|pel=pełnoziarnisty|pelnoz=pełnoziarnisty|zyt=żytni|zytn=żytni|kukur=kukurydziane|kuk=kukurydziane|kukcurry=kukurydziane curry|ryzo=ryżowe|soczew=soczewica|ziol=ziołowy|wielozi=wielozbożowe|skor=skóry|platki=płatki|owsian=owsiane|ows=owsiany|migd=migdałowy|mig=migdałowy|migdal=migdałowy|bari=barista|bar=barista|spiryt=spirytusowy|spiryt=spirytusowy|jableko=jabłkowy eko|konc=koncentrat|kon=koncentrat|koncpom=koncentrat pomidorowy|muszt=musztarda|ketch=ketchup|ket=ketchup|ketchup=ketchup|lagod=łagodny|pik=pikantny|przypraw=przyprawa|plast=w plastrach|plastr=w plastrach|plas=w plastrach|plastry=w plastrach|wior=wiórki|klin=klinek|kline=klinek|kostk=kostka|gor=górskie|grycz=gryczana|jag2=jaglana|para=parboiled|parab=parboiled|bio=bio|uht=UHT|bbq=BBQ|xxl=XXL|pinda=orzeszki|peanut=masło orzechowe|krem=krem|insm=instant|inst=instant|instow=instant|ins=instant|sasz=saszetka|sasze=saszetka|pouch=saszetka|toal=toaletowy|zmy=zmywarki|spag=spaghetti|asi=azjatycki|asia=azjatycki|udon=udon|cie=cienkie|cienk=cienkie|drozdz=drożdżówka|biszk=biszkopty|panc=pancakes|grill=grillowy|grillk=grillowy|sztuk=|sniad=śniadaniowy|lisc=liście|liscie=liście|strogono=strogonow|strogon=strogonow|rolka=|szalotka=szalotka|swiez=świeże|swiezy=świeży|swiez=świeży|swie=świeże|swiet=|oliw=oliwa|galar=galaretka|galark=galaretka|konjac=konjac|licz=liczi|chips=chipsy|czipsy=chipsy|skrzyd=skrzydełka|cw=ćwiartka|zol=żółty|bulec=bułeczki|kompl=|cappuccino=cappuccino|capuccino=cappuccino|muscappuccino=mus cappuccino|yog=jogurt|soj=sojowy|sojow=sojowy|sch=schabowy|szp=szpinak|bur=burak|buraki=buraki|wys=wysokobiałkowy|dorsz=dorsz|poj=pitny|snack=snack|koperek=koperek|pl=|mroznoz=mrożone|zestaw=zestaw|malinka=malina|smo=|wolnwyb=|woln=|wyb=|perog=pierogi|kap=kapusta|kisz=kiszona|grzyb=grzyby|sosw=sos|dzwonko=dzwonko|baraz=|kawalki=kawałki|kawal=kawałki|zw=|supe=|deserowa=|cukr=cukru|zagesz=zagęszczone|orie=|vit=z witaminami|mag=magnez|magvit=magnez i witaminy|ros=roślinny|dro=drobiowy|ener2=|jaj=jaja|extr=extra|hiszp=hiszpański|swi=świeży|nog=nogi|zmiel=|amare=amaretto|proteinow=proteinowy|kisi=kisiel|kis=kisiel|wat2=|wiej=wiejski|wiejs=wiejski|serwatk=|pas=|penne=penne|pen=penne|fus=świderki|fusi=świderki|manna=manna|jagl=jaglana|bak=|kiel2=|poledwic=polędwica|sopoc=sopocka|orzo=orzo|wieprz=wieprzowy|szew=|koktajl=koktajlowe|sucharki=sucharki|zapieksa=|muffi=|dod=dodatek|perla=|ziarn=ziarnami|warz=warzywa|konj=konjac|minu=minutowy|lett=|pral=praliny|wanilinowy=waniliowy|cukinie=cukinia|kapsulki=kapsułki|sam=|tk=|czos=czosnkowy|czosnk=czosnkowy|ceb=cebula|cebulk=cebulka|cebul=cebula|jogpitny=jogurt pitny|asso=|baby=baby|jab2=|muesli=musli|crunchy=crunchy|flor=|energyzer=|szpinakl=|sosy=sos|sza=|meksyk=meksykańska|kat=|kolba=kolba|tymb=|mia=|bla=bez laktozy|orzechowa=orzechowa|bajeczny=baton Bajeczny|tropic=tropikalny|wysokob=wysokobiałkowy|strzalk=|wrzy=|pur=|komand=|ab=|ryb=rybne|kbio=bio|kokoso=kokos|sier=|kra=|krain=|kosc=kości|caff=caffè|pros=|his=|atl=atlantycki|pat=patelnię|akti=|hep=|tet=|dobrost=dobrostan|piekn=piękno|excel=|swid=świderki|socz=z soczewicy|gklin=klinek|slodycz=słodyczy|wielk=|girsack=|piec=pieczony|schabz=schab z|cie2=|elektro=elektrolity|poznan=poznański|zmak=z makiem|slonecznik=słonecznika|sloneczni=słonecznika|rzodkiewk=rzodkiewki|owsiank=owsianka|odm=|men=|nac2=|zbor=|frankfurt=frankfurterki|weg=węgierskie|bukowka=bukówka|sky=skyr|jerozol=jerozolimski|vanilla=wanilia|wanilo=wanilia|serniczek=sernikowy|aromatcytrynowy=aromat cytrynowy|pieczyw=pieczywo|herbar=|nussb=|kubu=Kubuś|mlek=mleko|asian=azjatycki|graham=graham|jablk=jabłko|pietrusz=pietruszka|pietru=pietruszka|pieczark=pieczarki|kabanoski=kabanoski|don=doniczka|ilight=light|iso=|wlochy=włoska|zosia=|ola=|red=|wanilin=wanilia|happies=|crisp=crisp|kaps=kapsułki|tab=tabletki|tabletek=w tabletkach|tcar=|chak=|mlat=|truskawk=truskawka|odsw=odświeżające|draz=draże|pta=ptasie|frites=frytki|warzywniak=|meg=|ie=|panc=pancakes|kurk=|sosi=|szampon=szampon|makarony=makaron|pomiodry=pomidory|pinsa=pinsa|kosmezyjne=kosmetyczne|turbo=turbo|nacz=naczyń|happ=|stgill=St Gill|gill=Gill|exc=|ciel=cielęce|mlecz=mleczny|kebab=kebab|pierogow=|crazy=crazy|sour=sour|sou=sour|bel=|terr=|don2=`.split('|').map(x => x.split('=')));
  // te same litery znaczą co innego zależnie od produktu
  const CX = [[/^kasza/, { man: 'manna', sl: '', plo: '', natu: '', nat: '', jag: 'jaglana', ch: '', mal: 'malina', mlec: 'mleczna' }], [/^kapusta/, { mar: 'z marchewką' }], [/energetyczny/, { energy: '', energetyk: '', na: '', kee: '', klasyk: 'klasyczny', white: 'White', ultra: 'Ultra', mojito: 'mojito' }], [/^kanapka/, { pal: '' }], [/^(danie)/, { grill: 'grill' }], [/^śmietana/, { smiet: 'śmietana' }], [/^gnocchi/, { maka: 'mąka', gno: 'na gnocchi', di: '', pa: '', kluski: 'kluski' }], [/^mięso/, { fil: 'z filetu', nog: 'z nogi', k: 'z kurczaka' }], [/^napój (mleczny|proteinowy)/, { ciasteczk: 'ciasteczko', pro: '', wa: 'wanilia' }], [/^wędlina/, { pie: 'pieczony', eks: '' }], [/^szynka i/, { kr: 'krojony' }], [/^dorsz|^łosoś/, { pol: '' }], [/^cukierki/, { m: '', mag: '', extra: 'extra' }], [/^makaron/, { ser: 'ser', past: '', chiff: 'chifferi' }], [/^zupa/, { pom: 'pomidorowa' }], [/^makaron/, { fus: 'świderki', pas: '' }], [/^wafle/, { ser: 'serowe', sol: 'solą', mia: '' }], [/^skyr/, { an: 'ananas', wed: '', sba: '', sza: '' }], [/^sałatka/, { por: '' }], [/^masło/, { mlek: '' }], [/^orzechy/, {}], [/^sok/, {}], [/^krakersy/, { krak: 'krakersy', sol: 'sól', mini: 'mini' }], [/^ptasie/, { pta: 'ptasie', mle: 'mleczko', wed: '', bak: '' }], [/^lody/, { roz: '', marl: '', milk: 'Milk', big: 'Big' }], [/gazowany/, { oran: 'oranżada', ora: 'oranżada', cz: 'czerwony', cze: 'czerwony', bia: 'biały', citr: 'cytryna', orange: 'pomarańcza' }], [/^(tuńczyk)/, { pl: '' }], [/^herbata/, { mel: 'melisa', meli: 'melisa', zie: 'zielona', ziel: 'zielona', poma: 'pomarańcza', brit: 'British', emp: 'Empire', rooi: 'rooibos', rooib: 'rooibos', rem: '', kl: '' }], [/^(kurczak|indyk|mięso|wędlina|parówki|kiełbasa|wieprzowina|danie|wątróbka)/, { ind: 'indyka', indy: 'indyka', ziol: 'ziołowy', mal: 'malina', mas: 'maśle', koper: 'koperkowym', kar: 'karkówka', czos: 'z czosnkiem', bur: 'i burakiem', szp: 'ze szpinakiem', sier: '', ceb: 'z cebulą', kr: 'krojony', cho: '', chob: '', k: 'kurczaka', kub: 'Kubuś', wolnwyb: '', slt: '', in: 'indyka', fil: 'filet' }], [/^szynka i/, { ind: 'indyka', czos: 'czosnkowy', pi: '' }], [/^(ser żółty)/, { krol: 'królewski', bial: 'biały', ceb: 'cebula', swi: '', swiat: '', kaszeb: 'kaszubski', pomir: '', b: '' }], [/^twaróg/, { twarozek: 'twarożek', kraj: '', klin: 'klinek', pom: 'pomidor', ba: 'bazylia', sol: 'solankowy', wie: 'wiejski', wiej: 'wiejski', serniczek: 'sernikowy' }], [/^papryka/, { sl: 'słodki' }], [/^warzywa i/, { kon: 'konserwowy' }], [/^gruszki/, { kon: 'konferencja', gru: 'gruszka' }], [/^sałata/, { mix: 'mieszanka', mixsalatmllis: 'mieszanka młodych liści', mixsaatmlis: '', sunny: '', lodo: 'lodowa' }], [/^pierogi/, { se: 'z serem', ja: 'i jagodami', pier: 'pierogi', bar: '', serem: 'serem', kap: 'z kapustą', grzyb: 'i grzybami', grzyby: 'i grzybami', mieso: 'z mięsem' }], [/^przyprawy/, { we: 'wędzona', ziele: 'ziele', mly: 'mielony', kur: 'kurczaka', kurc: 'kurczaka', indy: 'indyka', zurk: 'żurku', slodk: 'słodka' }], [/roślinny/, { ryz: 'ryżowy', kar: 'karmel', sl: 'słodzony', oran: 'pomarańcza', orzech: 'orzech', nie: '', mleko: '' }], [/^(jajka)/, { l: '', wyborze: '', w: '' }], [/^piwo/, { warka: 'Warka', radler: 'Radler', classic: 'Classic', got: '', zero: 'zero' }], [/^wino/, { spar: '', granselect: '', gran: 'Gran', select: 'Select' }], [/^(baton|czekolada|wafelki|lody)/, { bar: '', activ: '', nug: 'nugat', mle: 'mleczny', dz: '', mag: '', kor: '', bp: '', roz: 'różany', smo: '', porz: 'porzeczka', sok: 'sok', ko: 'kokos', ha: '', co: '', cz: 'czekolada', mil: 'Milka' }], [/^(wafle)/, { pie: 'pieprz', sok: 'sok' }], [/^kisiel/, { sk: '', wi: 'wiśnia', cy: 'cytryna', mio: 'miód', slodka: '', chwila: '', mal: 'malina' }], [/^budyń/, { bc: '' }], [/^bataty|^ziemniaki/, { sl: 'słodki' }], [/izotoniczny/, { mag: 'magnez', bar: '' }], [/^burger|^mięso/, { zwarzywa: 'z warzywami' }], [/^dżem/, { rapso: '' }], [/^pomidory w/, { pom: 'pomidorowy', cale: 'całe' }], [/^sos/, { warz: 'warzywa', sro: 'śródziemnomorski', dziki: '' }], [/^tuńczyk/, { sosie: 'sosie', sos: 'w sosie' }], [/^bulion/, { warz: 'warzywny', eko: 'eko' }], [/^kiełki/, { kiel: 'kiełki' }], [/^kapusta/, { kap: 'kapusta', kisz: 'kiszona' }], [/^jabłk/, { red: 'Red', golden: 'Golden', chief: 'Chief' }], [/^pasztet/, { piec: 'z pieczarkami' }], [/^mleko/, { mlek: 'mleko' }], [/^chleb/, { ziarna: 'ziarna' }], [/^oliwa/, {}], [/^ser pleśniowy/, { cam: 'camembert', ser: 'ser' }], [/^papryka/, { szt: '' }]];
  const SKIP = new Set('luz szt sztuk sztuka opak opa opakowanie vf kw wg gn n g k s e x l a r b c p d kg kcal pol polska polski polskie polskiej polsk mix premium mega paczka lpet pet pus pusz puszka lpus lpusz spozywcze spozywczy ie anty poj cm nadz smaku own namm nam xxl duo sba nowy ml pak girsack golden rolek rolki rol kr be bebeauty st gb fan jnfolia pack'.split(' '));
  const PREP = new Set(['z', 'ze', 'w', 'do', 'na', 'bez', 'i', 'o', 'o', 'dla', 'po', 'ala']);
  // rodzaj, gdy w nazwie nie ma żadnego rzeczownika
  const HEAD = { 'inne ryby': '', 'cebula': '', 'gruszki': 'gruszki p', 'ptasie mleczko': 'ptasie mleczko n', 'kiełki': 'kiełki p', 'krokiety': 'krokiety p', 'wołowina': 'wołowina f', 'wieprzowina': 'schab m', 'szynka i wędliny': 'wędlina f', 'wędlina drobiowa': 'wędlina f', 'danie gotowe': 'danie gotowe n', 'przyprawy': '', 'cukierki': 'cukierki p', 'krakersy i paluszki': 'krakersy p', 'płatki i musli': 'płatki p', 'ciasto i ciastka': 'ciastka p', 'wafle ryżowe': 'wafle p', 'gnocchi i kluski': 'kluski p', 'warzywa i owoce z puszki': '', 'dodatki do pieczenia': '', 'elektrolity i suplementy': '', 'środki czystości': '', 'środki do prania': '', 'środki do zmywarki': '', 'kosmetyki': '', 'kwiaty i rośliny': '', 'koperek i zioła': '', 'pesto i hummus': '', 'bulion i fix': '', 'owoce egzotyczne': '', 'musztarda i majonez': '', 'sałatka i surówka': '', 'burrata i mascarpone': '', 'sałata': 'sałata f', 'grzyby': '', 'suszone owoce': '', 'pomidory w puszce': 'pomidory p', 'kasza dla dzieci': 'kaszka f', 'frytki i talarki': 'frytki p', 'wafelki': 'wafelek m', 'opakowanie': '', 'śledź': 'śledź m', 'rajstopy i skarpety': '', 'kawa zbożowa': 'kawa zbożowa f', 'włoszczyzna': '', 'kapusta': '', 'deser': 'deser m', 'roślinne zamienniki mięsa': 'kotlet roślinny m', 'krem do smarowania': 'krem m', 'płyn do naczyń': 'płyn do naczyń m', 'orzechy': 'orzechy p', 'napój mleczny': 'napój mleczny m', 'bułki': 'bułka f', 'jajka': 'jajka p' };
  const gen = t => { const h = (HEAD[t] ?? t).split(' '); if (HEAD[t] !== undefined) return HEAD[t] ? [h.slice(0, -1).join(' '), h.at(-1)] : ['', 'm']; const x = NN.find(q => q[1] === h[0]); return [t, x?.[2] || (/a$/.test(h[0]) ? 'f' : /[yi]$/.test(h[0]) ? 'p' : /[oe]$/.test(h[0]) ? 'n' : 'm')]; };
  const bend = (a, g) => g === 'm' || !/[yi]$/.test(a) ? a : g === 'f' ? /[kg]i$/.test(a) ? a.slice(0, -1) + 'a' : /i$/.test(a) ? a + 'a' : a.slice(0, -1) + 'a' : /i$/.test(a) ? a + 'e' : a.slice(0, -1) + 'e';
  const nmemo = new Map();
  // zlepki, z których sam skrót nie wystarcza: gotowa nazwa → poprawna
  const POL = new Map(`Ciastka sernikowe na zimno truskawkowe=Sernik na zimno truskawkowy|Serek twój smak w plastrach=Serek Twój Smak w plastrach|Jaja ściółkowe mięso=Jaja ściółkowe|Jaja ściółk=Jaja ściółkowe|Stek z tuńczy=Stek z tuńczyka|Pierogi z kurczaka=Pierogi z kurczakiem|Żurawinowy=Żurawina suszona|Brzoskwiniowy=Brzoskwinie w puszce|Waniliowy bourb=Wanilia bourbon|Pomarańczowy=Pomarańcza|Kwaśny cytrynowy=Kwas cytrynowy|Proszek do pieczony=Proszek do pieczenia|Arg rib eye stek=Stek rib eye argentyński|Wołowina argent rostbef=Rostbef argentyński|Stek z rostbef bez kości=Stek z rostbefu bez kości|Kurczak skrzydła z kurczaka=Skrzydła z kurczaka|Napój energetyczny Kwag jabłkowy zero=Napój energetyczny kwaśne jabłko zero|Napój energetyczny jabłkowy=Napój energetyczny kwaśne jabłko|Napój energetyczny na mięso=Napój energetyczny|Napój move magnez z witaminami=Napój izotoniczny magnez z witaminami|Napój izotoniczny move magnez=Napój izotoniczny magnez|Napój izo wieloowocowy=Napój izotoniczny wieloowocowy|Napój zero=Napój gazowany zero|Napój mojito=Napój gazowany mojito|Rogal days max oreo=Rogal max oreo|Ser cebula=Chipsy ser-cebula|Grillowy papryka=Chipsy grillowana papryka|Oven baked cebula=Chipsy oven baked cebula|Chipsy oven baked z kurczaka tym=Chipsy oven baked kurczak-tymianek|Chipsy green oni=Chipsy zielona cebulka|Chrupki przysnacki prażynkikurczak=Prażynki kurczak|Big activ zielona mięso=Herbata zielona|Herbata rooibos pomidor cynamon=Herbata rooibos pomarańcza-cynamon|Herbata zielona owoce cytrynowa=Herbata zielona cytrynowa|Herbata dobrostan piękno=Herbata Dobrostan Piękno|Herbarium rumianek=Herbata rumianek|Herbata zielnik melisa=Herbata melisa|Zestaw herbata=Zestaw herbat|Herbata lipa grejpfrut-malina torebek=Herbata lipa-grejpfrut-malina|Baton burak porzeczkowy=Baton burak-porzeczka|Baton biały słony orzechowy=Baton białkowy słony orzech|Baton proteinowy nugat=Baton proteinowy karmel-nugat|Kiełki rzodkiewk=Kiełki rzodkiewki|Kiełki koniczy=Kiełki koniczyny|Kiełki słoneczni=Kiełki słonecznika|Kiełki słonecznik=Kiełki słonecznika|Pomidor malino=Pomidor malinowy|Pomidor mięso czerwony=Pomidor mięsisty czerwony|Papryka słodzona wędzona=Papryka słodka wędzona|Sernikowe na zimno truskawki=Sernik na zimno truskawkowy|Mozzarella buf=Mozzarella di bufala|Mozzarella chedda=Mozzarella z cheddarem|Wędlina polędw sopocka=Polędwica sopocka|Wędlina schab z wędzarni=Schab z wędzarni|Schab szynka naturalny=Schab i szynka|Skrzydełka Kubuś=Skrzydełka z kurczaka|Paszteciki mięso=Paszteciki z mięsem|Cedrob kabanosy z mieszanka jeleń=Kabanosy z jeleniem|Danie gotowe wysokobiałkowe grill z kurczaka=Kurczak z grilla z warzywami i purée|Filet sos ryż=Filet w sosie z ryżem|Ryba w sosie hawajskim ryż=Ryba w sosie hawajskim z ryżem|Warzywa na patelnię mrożone krojone=Warzywa na patelnię mrożone|Burger wołowy z warzywa=Burger wołowy z warzywami|Makaron warzywa vege=Makaron warzywny|Ser wysokobiałkowy wiórki=Ser wysokobiałkowy w wiórkach|Serek wie=Serek|Lody różany wafel=Lody rożek waflowy|Lody różany czekoladowe=Lody rożek czekoladowy|Lody doub bill=Lody Double|Mancuso lody kakaowe zero=Lody kakaowe zero|Ciastka granat colomba classica=Colomba klasyczna|Ciastka ciasteczkowe owies=Ciastka śniadaniowe owsiane|Cukierki oblaty słodkie=Oblaty słodkie|Lizak chupa chudy milky=Lizak Chupa Chups mleczny|Żelki nimm śmiejżelki miekusie=Śmiejżelki nimm2|Żelki śmiejż=Śmiejżelki|Cukierki masło orzechowe=Cukierki orzechowe|Czekolada agrest w czekoladzie=Agrest w czekoladzie|Czekolada z chrupki ryż=Czekolada z chrupkami ryżowymi|Krem italia pistacjowy=Krem pistacjowy|Mus Kubuś bab jabłko-brzoskwinia=Mus Kubuś jabłko-brzoskwinia|Mus riso proteinowy waniliowy=Riso proteinowe waniliowe|Mus riso proteinowy czekoladowy=Riso proteinowe czekoladowe|Pudding pan cot mango-marakuja=Panna cotta mango-marakuja|Wafle czkeolada=Wafle czekoladowe|Wafle cebula=Wafle cebulowe|Wafle zielona cebulka=Wafle z zieloną cebulką|Wafle soczewica=Wafle z soczewicy|Wafle ryż kukurydziane curry=Wafle ryżowo-kukurydziane curry|Wafle ryż z solą=Wafle ryżowe z solą|Wafle pomidor bazylia=Wafle pomidor-bazylia|Octim ocet jabłkowy eko=Ocet jabłkowy eko|Ocet POcet jabłkowy 6%=Ocet jabłkowy 6%|Ryż parboiled plo=Ryż parboiled|Koncentrat pomidorowy culineo=Koncentrat pomidorowy|Sos warzywa śródziemnomorski=Sos z warzywami śródziemnomorski|Sos sojowy mniej=Sos sojowy mniej soli|Płatki owsianka morelowe=Owsianka morelowa|Dżem truskawk=Dżem truskawkowy|Grejpfruty grapef czerwone=Grejpfrut czerwony|Anansy w plastrach=Ananas w plastrach|Sałata mieszanka młodych liści gvf=Mieszanka młodych liści|Kuchado ziemniaki=Ziemniaki|Dijo tortilla pomidor=Tortilla pomidorowa|Power caps=Kapsułki do prania|Bev płyn do płuk sens=Płyn do płukania|Płyn do prania płukania=Płyn do prania|Caffeine kapsułki=Kofeina w kapsułkach|Triggy tabletki elektrolity=Elektrolity w tabletkach|Patyczki higieniczne beauty=Patyczki higieniczne|TorbaZakupowaPapier=Torba papierowa|Kaucja butelkaPET=Kaucja butelka PET|Chleb polbag pełnoziarnisty=Chleb pełnoziarnisty|Sopelki wedzone=Sopelki wędzone|Super fish miruna nowozel filet=Filet z miruny|Pizza pepper=Pizza pepperoni|Pizza chori=Pizza chorizo|Pizza pinsa mini=Pinsa mini|Ziemniaki słodkie bataty=Bataty|Szynka pierś z kurczaka=Szynka z piersi kurczaka|Parówki pierś z kurczaka=Parówki z piersi kurczaka|Parówki ber kids=Parówki Berlinki Kids|Lbbq sznycel grillowy=Sznycel grillowy|Krokiety pieczone ser=Krokiety pieczone z serem|Nuggetsy ciecierzyca groszek=Nuggetsy z ciecierzycy i groszku|Kiełbasa zywiecka=Kiełbasa żywiecka|Jogurt owoce wiśniowy=Jogurt wiśniowy|Daktyle krem mas=Daktyle krem masło orzechowe|Bułki burger mpano=Bułki do burgerów|Kisiel malinowy miód=Kisiel malina-miód|Biała krówka=Wafelek biała krówka|Babka marmur=Babka marmurkowa|Sweet yummy baton=Baton sweet yummy|Gratka jogurt pitny truskawka-banan=Jogurt pitny truskawka-banan|Kapitańskie paluszki rybne=Paluszki rybne|Coco jogurt=Jogurt kokosowy|Deser tapiok black sugar=Tapioka black sugar|Deser tapioka mango=Tapioka mango`.split('|').map(x => x.split('=')));
  function nice(n) {
    n = String(n || ''); let out = nmemo.get(n); if (out) return out; const o = read(n), t = o.t, [own, rest0] = strip(n);
    const size = o.r ? o.j === 'szt' ? o.r + ' szt.' : o.r >= 1000 ? String(o.r / 1000).replace('.', ',') + (o.j === 'g' ? ' kg' : ' l') : `${o.r} ${o.j}` : '', done = (a, b = o.m) => { out = { n: a, b, z: size }; nmemo.set(n, out); return out; };
    if (!n || nameless(n) || /^(kaucja|zakupy)$/i.test(n)) return done(n, '');
    if (POL.has(n)) return done(POL.get(n), ''); if (t === 'opakowanie') return done(n.replace(/T-?shirt/i, 'T-shirt').replace(/\s*\d+ ?(szt\.?|j)$/i, '').replace(/^./, c => c.toUpperCase()), '');
    const brand = BRANDS.find(([, r]) => r.test(split(rest0)));
    let ws = cut(rest0.replace(/^\d+\//, '').replace(/(\d)\s*(KG|G|ML|L)(?=[A-ZĄĆĘŁŃÓŚŹŻ][a-zżź])/g, '$1 ').replace(/mlekświez/i, 'Mleko Świeże ').replace(/m\.?mleka?\b/i, 'mleko').replace(/^Indykw/, 'Indyk w ').replace(/P\/P(?=łuk)/, ' płyn do p').replace(/\bD\/(?=\p{L})/giu, ' do ').replace(/nD\/nacz/i, 'n do naczyń ').replace(/muscapp/i, 'Mus Capp').replace(/0 ?%? ?cukru/i, ' bez cukru ').replace(/ketchuppik/i, 'Ketchup Pik ').replace(/spag(?=asi)/i, 'Spag ').replace(/wo[łl]nwyb/i, '').replace(/b\/lakt\w*/gi, ' bez laktozy ').replace(/b\/c/gi, ' bez cukru ').replace(/^#/, '').replace(/&/g, ' ')).replace(/\d+(?:[.,]\d+)?\s*%/g, ' ').replace(/\d+(?:[.,]\d+)?/g, ' ').split(/[^\p{L}’']+/u).filter(Boolean).map(w => [flat(w).replace(/[^a-z]/g, ''), w]);
    if (brand && t !== 'cola') { const s = ' ' + ws.map(w => w[0]).join(' ') + ' ', m = brand[1].exec(s); if (m) { let p = 1; ws = ws.filter(([f]) => { const a = p; p += f.length + 1; return !(a < m.index + m[0].trimEnd().length && a + f.length > m.index); }); } }
    if (t === 'cola') ws = ws.filter(([f]) => /^(zer|zero|light|lemon|int|orig|cherry|lime|vanil)/.test(f) && f !== 'orig');
    const cx = Object.assign({}, ...CX.filter(([r]) => r.test(t)).map(q => q[1])), parts = []; let g = '', prep = '', gener = false; const flav = [], tail = new Set(), dupe = new Set();
    const ALW = /^(protein|proteina|proteiny|high|peanut|energy|lemon|orange|strawberry|raspberry|hazelnut|onion|hipro|kbio|kosmezyjne|pomiodry|jablk|tabletek|kaps|asian|makarony|vanilla|zosia|ola|bez|pietrusz|pietru|pieczark|jablk|anansy)$/, human = !/[a-ząćęłńóśźż][A-ZĄĆĘŁŃÓŚŹŻ]/.test(rest0) && ws.length > 1 && ws.filter(([f]) => !SKIP.has(f) && !PREP.has(f)).every(([f]) => f.length > 3 || /^(ser|sos|mus|sok|bio|uht|hot)$/.test(f));
    for (let i = 0; i < ws.length; i++) {
      let [f, w] = ws[i]; const nx = ws[i + 1]?.[0] || '';
      if (PREP.has(f)) { if (ws.slice(i + 1).some(q => !SKIP.has(q[0]))) prep = w.toLowerCase(); continue; }
      if (/^(zer|zero)$/.test(f)) { tail.add('zero'); prep = ''; continue; }
      if (/^(bezlak|bezlakt|lakt|lakto|laktoz|laktozy|lacf|lak|blakt)/.test(f) && t !== 'inne') { tail.add('bez laktozy'); prep = ''; continue; } if (prep === 'bez' && /^cuk/.test(f)) { tail.add('bez cukru'); prep = ''; continue; }
      if (/^(light|ligh|lig|lekk|lekki)$/.test(f)) { tail.add('light'); prep = ''; continue; }
      let ex = f in cx ? cx[f] : f === 'bez' ? 'bez' : null; if (ex == null && SKIP.has(f)) continue;
      const mt = MM.find(([k]) => f.length > 2 && k.startsWith(f) || f.startsWith(k.slice(0, 5)) || k === 'ges' && /^ges/.test(f)) || (ex === 'kurczaka' ? MM[0] : ex === 'indyka' ? MM[1] : f === 'kur' || f === 'zkur' || f === 'zkurcz' ? MM[0] : f === 'zind' ? MM[1] : null);
      if (mt && !/^przyprawy|^bulion/.test(t)) { if (!parts.length) { parts.push(mt[0] === 'ges' ? 'gęś' : mt[0]); g = 'm'; } else if (!parts.includes(mt[1])) { if (!gener && !/ z$| z /.test(' ' + parts.at(-1)) || prep) parts.push('z'); parts.push(mt[1]); } prep = ''; gener = true; continue; }
      const pair = /^(kwas|kw|kwasn\w*)$/.test(f) && /^jab/.test(nx) ? 'kwaśne jabłko' : /^(sl|slo|slon\w*)$/.test(f) && /^kar/.test(nx) ? 'słony karmel' : /^bia/.test(f) && /^cze/.test(nx) ? 'biała czekolada' : f === 'peanut' || /^mas/.test(f) && /^orz/.test(nx) ? 'masło orzechowe' : /^orz/.test(f) && /^lask/.test(nx) || f === 'hazelnut' ? 'orzech laskowy' : /^owoc/.test(f) && /^les/.test(nx) ? 'owoce leśne' : ''; if (pair && prep !== 'bez') { if (t === 'czekolada' && /^biała/.test(pair)) { parts.push('\u0002biały'); i++; continue; } flav.push([FF.find(q => q[1] === pair)]); parts.push('\u0001' + (flav.length - 1)); if (!/^(hazelnut)$/.test(f) && !(f === 'peanut' && !/^but/.test(nx))) i++; prep = ''; continue; }
      if (/^(high|hig|hp)$/.test(f) && /^pro/.test(nx)) i++; if (/^cukr/.test(f) && tail.has('zero')) continue;
      if (/^(filet|filety)$/.test(parts.at(-1)) && /^(pier|piers|piersi)$/.test(f) && !prep) { parts.push('z piersi'); gener = true; continue; }
      const full = human && !ALW.test(f) && !(f in AL && !NN.some(q => q[0] === f) && f.length < 6);
      if (ex == null) { const lit = NN.find(q => q[0] === f) || AA.find(q => q[0] === f) || FF.find(q => q[0] === f); ex = lit ? lit[1] : f in AL && !full ? AL[f] : null; if (ex == null && f.length > 2 && !full) { const q = NN.find(q => q[0].startsWith(f) && f.length > 3) || AA.find(q => q[0].startsWith(f) && f.length > 3); const fq = FF.find(q => q[0].startsWith(f) && f.length > 3); if ((g || t && KIND[t] !== 'warzywa i owoce' && t !== 'suszone owoce') && fq) ex = fq[1]; else if (q || fq) ex = (q || fq)[1]; if (false) ex = q[1]; } }
      if (ex === '') { continue; } if (ex == null) { if (f.length < 3 && !human) { prep = ''; continue; } ex = /^[A-ZĄĆĘŁŃÓŚŹŻ]+$/.test(w) || parts.length ? w.toLowerCase() : w; }
      const fx = flat(ex), nn = NN.find(q => q[1] === ex), aa = AA.find(q => q[1] === ex), ff = FF.find(q => q[1] === ex); if (dupe.has(fx) && !/^z$/.test(fx)) { prep = ''; continue; } dupe.add(fx);
      if (/^w$/.test(prep) && ff?.[1] === 'czekolada') { parts.push('w czekoladzie'); prep = ''; continue; }
      if (!prep && (ff?.[1] === 'czekolada' && t === 'czekolada' || ff?.[1] === 'kawa' && /^kawa/.test(t))) continue;
      if (prep) { if (/^(z|ze)$/.test(prep) && ff && !full && flat(w).length <= flat(ex).length) { parts.push(prep, /a$/.test(ex) ? ex.slice(0, -1) + 'ą' : /[aeiouyąęó]$/.test(ex) ? ex : ex + 'em'); prep = ''; continue; } const lit = w.toLowerCase(), end = /(em|ami|ą|ach|u|ami|ych|im|ym|iem|ie|mi|ów|i|y|a)$/.test(lit) && fx.length <= f.length + 1 || full; parts.push(prep); if (nn?.[3] && !(end && /[ąmhi]$/.test(lit)) && /^(z|ze|do|bez)$/.test(prep)) { parts.push(nn[3]); gener = true; } else parts.push(end ? lit : ex); prep = ''; if (/^(z|ze)$/.test(parts.at(-2)) && /^(filet|piers)/.test(f)) gener = true; continue; }
      if (nn && !g && !(ff && t && KIND[t] !== 'warzywa i owoce' && t !== 'suszone owoce')) { parts.push(ex); g = nn[2]; continue; }
      if (ff && !(full && /ow(y|a|e|i|ych|ą)$/.test(w))) { flav.push([ff, parts.length]); parts.push('\u0001' + (flav.length - 1)); continue; }
      if (/^saszetk/.test(ex)) { tail.add('w saszetce'); continue; } if (/^(z|ze) (filetu|nogi|piersi)$/.test(ex)) gener = true; if (gener && nn?.[3] && /^(filet|pier|szynk|nog|udz|poled)/.test(fx)) { parts.push(nn[3]); continue; }
      if (aa || AA.some(q => q[1] === ex)) { parts.push('\u0002' + ex + (fx !== f && (full || fx.length <= f.length) ? '\u0003' + w.toLowerCase() : '')); continue; }
      parts.push(ex);
    }
    let [hw, hg] = gen(t); const lit0 = parts.find(p => !/^[\u0001\u0002]/.test(p));
    // przymiotnik albo smak przed rzeczownikiem: „mleko proteinowe”, a nie „proteinowe mleko”
    { const h = g ? parts.findIndex(p => NN.some(q => q[1] === p)) : -1; if (h > 0 && parts.slice(0, h).every(p => /^[\u0001\u0002]/.test(p) || p === 'UHT' || p === 'bio' || p === 'eko')) parts.unshift(parts.splice(h, 1)[0]); }
    if (/^(z|ze|w|bez|do)$/.test(parts[0])) g = '';
    if (t === 'skyr pitny' && g && !parts.some(p => /pitny/.test(p))) parts.splice(1, 0, 'pitny');
    if (g) hg = g; else if (hw && !(lit0 && flat(lit0).slice(0, 4) === flat(hw).slice(0, 4)) && !(/^danie/.test(t) && lit0?.length > 5)) { const e = parts.map(p => p.replace(/^\u0002/, '').split('\u0003')[0]); parts.unshift(...hw.split(' ')); for (let i = hw.split(' ').length; i < parts.length; i++) if (e[i - hw.split(' ').length] && hw.split(' ').some(h => flat(h) === flat(e[i - hw.split(' ').length]))) { parts.splice(i, 1); e.splice(i - hw.split(' ').length, 1); i--; } }
    const one = flav.length === 1; let txt = parts.map((p, i) => { if (p[0] === '\u0001') { const q = flav[+p.slice(1)][0]; return one ? q[2] ? bend(q[2], hg) : q[1] : (i && parts[i - 1][0] === '\u0001' ? '\u0004' : '') + q[1]; } if (p[0] === '\u0002') { const [a, lit] = p.slice(1).split('\u0003'); return lit || bend(a, hg); } return p; }).join(' ').replace(/ \u0004/g, '-').replace(/\u0004/g, '');
    const pct = o.v.filter(v => /%$/.test(v)).map(v => v.replace('.', ',')); if (t === 'cola') { txt = !o.m ? 'Cola' : /cola|pepsi|pepper/i.test(o.m) ? o.m : 'Cola ' + o.m; }
    txt = txt.replace(/^(ser|jogurt) (?=mozzarella|twaróg|burrata|gorgonzola|skyr|(proteinowy|pitny|wysokobiałkowy) skyr)/i, '').replace(/^(proteinowy|pitny|wysokobiałkowy) skyr/, 'skyr $1').replace(/^mięso mielone z z /, 'mięso mielone z ').replace(/\b(z|w) (z|w) /g, '$2 ');
    txt = txt.trim().replace(/^papier$/i, 'papier toaletowy').replace(/^ręcznik$/i, 'ręcznik papierowy').replace(/^turbo ręcznik/i, 'ręcznik papierowy turbo').replace(/ (\S+) \1(?= |$)/g, ' $1').replace(/^(\S+) \1(?= |$)/i, '$1');
    if (parts.length && !g && hw && /^[A-Z]/.test(txt) === false) txt = txt.replace(/^(\S+ )([A-ZĄĆĘŁŃÓŚŹŻ])(?=[a-ząćęłńóśźż])/, (m, a, b) => /^(wino|kasza dla|sałata|napój energ|piwo|lody|zupa)/.test(t) ? m : a + b.toLowerCase());
    txt = [txt.replace(/\s+/g, ' ').trim(), ...pct, ...[...tail].sort((a, b) => (a === 'zero') - (b === 'zero') || (a === 'w saszetce') - (b === 'w saszetce'))].filter(Boolean).join(' ');
    if (t === 'cola' && ws.some(([f]) => /^(lemon)/.test(f))) txt = txt.replace(/( zero)?$/, ' cytrynowa$1'); if (!txt) txt = t || n;
    txt = (txt[0].toUpperCase() + txt.slice(1)).replace(/ vac$/, '').replace(/^Napój proteinowy wysokobiałkowy /, 'Napój proteinowy '); return done(POL.get(txt) || txt, t === 'cola' ? '' : o.m);
  }
  const deposit = n => /^(kaucja|puszka zwrot|butelka (pet|plast|zwrot|szkl.*zwr))/i.test(String(n || '').trim());

  // ---------- polskie sklepy, piekarnie i lokale: nazwa z wyciągu → rodzaj zakupu ----------
  // „Nazwa” szuka całej nazwy, „Nazwa:wzór” własnego wzoru. Kolejność ma znaczenie: piekarnia przed ogólnym słowem „sklep”.
  const SHOPT = String.raw`# pieczywo
Putka|Lubaszka:lubaszka|Galeria Wypieków:galeria wypiek|Gorąco Polecam:goraco polec|Grzybki:piekarni\w* grzybki|Hert:piekarni\w* hert|SPC:\bspc sklep|Oskroba|Piekarnia Familijna:familijn|Fawor:\bfawor\b|Handelek|Awiteks|Buczek:piekarni\w* buczek|Pochopień:piekarni\w* pochop|Szwajcarka:piekarni\w* szwajcar|Hampelek|Pellowski:piekarni\w* pellow|Szydłowski:piekarni\w* szydlow|Wasąg:\bwasag\b|Błonie:piekarni\w* blonie|Sarzyński:piekarni\w* sarzyn|Mielżyński:piekarni\w* mielzyn|Nowakowski:piekarni\w* nowakow|Rogal:piekarni\w* rogal|Vini:piekarni\w* vini|Tyrolska:piekarni\w* tyrol|Bagieteczka|Zaborowski:piekarni\w* zaborow|Gwóźdź:piekarni\w* gwozdz|Jakubowski:piekarni\w* jakubow|Aromat:piekarni\w* aromat|Hoffmann:piekarni\w* hoffmann|Limaro|Dybalski:piekarni\w* dybal|Społem Piekarnia:spolem piek|Tradycyjny Smak:tradycyjny smak|Cała w Mące:cala w mac|Kromka:\bkromka\b|Nasza Piekarnia|Chlebak:\bchlebak|Baker Street:baker street|Paul:\bpaul boul|Vincent:\bvincent (cafe|boul|piek|nowy)|Lajkonik Piekarnia:lajkonik (piek|cafe|sp|krak)|Złoty Kłos:zloty klos|Aux Merveilleux|Charlotte:\bcharlotte\b|Lviv Croissants:lviv crois
Piekarnia:piekarn|piekarz|sklep piek|\bpiek\b|\bpieka\b|\bbakery\b|boulanger|\bwypiek|\bchleb|\bbulk[ai]\b|\bbagiet|\bcroiss|\bcrois\b
# słodycze i przekąski
Grycan|Good Lood|Lodolandia|Wedel:\bwedel\b|Pijalnia Czekolady:pijalni\w* czek|Krakowski Kredens|Stara Pączkarnia:paczkar|Dobra Pączkarnia:paczkarni|MS Cookie:\bms cookie|Lukullus|A. Blikle:\bblikle|Słodki Wentzl:wentzl|Cukiernia Sowa:cukierni\w* sowa|sowa cukier|T. Deker:\bdeker\b|U Lodziarzy:lodziarz|Bubblejoy|Bafra:bafra kebab lod|Waffle:waffle|Gofry:\bgofr|Automat z przekąskami:\bvend(ing)?\b|Cukiernia:cukierni|cukier\b|\blody\b|\blodow\b|manufaktura lod|lodziarn|\bgelat|\bdonut|\bpaczk[oi]?\b|\bcookie|\bciast
# gastro
McDonald’s:mc ?donald|KFC:\bkfc\b|Burger King|Subway|Pizza Hut|Domino’s:domino ?s? pizza|dominos|Telepizza|Da Grasso|Pizza Guseppe|Pizzeria:\bpizz|Max Burgers:max burger|Popeyes|Taco Bell|Salad Story|North Fish|Olimp:bar olimp|Sphinx:\bsphinx\b|Pasibus|Bobby Burger|Zahir Kebab|Amrit|Kebab:\bkeba?b?\b|doner|gyros|falafel|Berlin Döner|Thai Wok|Koku Sushi|Sushi:\bsushi\b|Ramen:\bramen\b|Sfinks|Chłopskie Jadło|Zapiecek:\bzapiecek\b|Pierogarnia:pieroga|Bar Mleczny:bar mlecz|Pyszne.pl:pyszne|Glovo:\bglovo|Uber Eats:uber ?eats|Bolt Food:bolt ?food|Wolt:\bwolt\b|Foodsi|Too Good To Go:too ?good ?to ?go|tgtg
Starbucks|Costa Coffee:costa cof|Green Caffè Nero:caffe nero|green caff|green coff|Etno Cafe|So Coffee|Czas na Herbatę:czas na herb|Kawiarnia:kawiarn|\bcafe\b|\bcaffe\b|\bcoffee?\b|\bkawa\b|\bespresso|Bubble tea:bubble|Lokal gastronomiczny:restaur|\bbistro|\bburger|\bbar\b|\bgastro|\btrattor|\bosteri|\bpub\b|\bjadlo|\bobiad|\bkuchni[ae]\b|street food|\bcuis(ine)?\b|\bgrill\b|\bwok\b|\bviet|\bcatering|\bstolowk|\bhummus|\bcanteen
# sklep
Biedronka:biedronk|jeronimo|Żabka:\bzabk|Lidl:\blidl\b|Kaufland:kaufland|Auchan:auchan|Carrefour:carrefour|Dino:\bdino\b|Netto:\bnetto\b|Aldi:\baldi\b|Stokrotka:stokrotk|Lewiatan:lewiatan|Eurospar:eurospar|Spar:\bspar\b|Intermarché:intermarch|E.Leclerc:leclerc|Polomarket|Topaz:\btopaz (mark|delik|sp)|Mila:\bmila mark|Chata Polska:chata pol|Delikatesy Centrum:delikatesy centr|Groszek:(sklep|delik)\w* groszek|groszek sp|ABC:\bsklep abc|\babc (na kol|sklep)|Odido:\bodido|Livio:\blivio|Małpka Express:malpka|Freshmarket:fresh ?market|Społem:spolem|spoldzielni[ae]? (spoz|hale|wola)|\bpss\b|Hale Banacha:hale bana|Hala Mirowska:hala mir|Hala Kopińska:hala kop|MarcPol|Arhelan|Prim Market|Nasz Sklep:\bnasz sklep|Euro Sklep|Gama:\bgama (delik|sklep)|Rabat Detal|Sedal|Minuta 8|Bi1:\bbi1\b|Makro:\bmakro\b|Selgros|Eurocash|Frisco:\bfrisco|Barbora|Lisek:\blisek (app|sp)|Jush:\bjush\b|Piotr i Paweł:piotr i paw|Alma Market|Organic Farma Zdrowia:organic farma|Bio Family|Kuchnie Świata:kuchnie swiat|Naturalsi:organic market|\bnaturals|Mleczarnia:mleczarni|Mokpol|Megasam|Supersam|Merkury Market Spożywczy:merkury spoz|Sano:\bsano (delik|sp)|Gram Market|Frac:\bfrac delik|Rarytas:\brarytas|Jantar:\bjantar delik|Soplicowo|Witamina:\bwitamina|Galeria Smaków:galeria sma|Eurospin:eurospin|Rewe:\brewe\b|Edeka|Billa|Tesco|Mercadona|Konzum|Penny:\bpenny mark|Albert Heijn|Coop:\bcoop\b|Pam Panorama|Conad
Wędliny Dudy|Sokołów Sklep:sokolow s|Krakowska Kiełbasa|Olewnik|Zakłady Mięsne:zakl\w* mies|Sklep mięsny:\bmiesn|\bwedlin|\bwedzarni|masarni|rzezni|\brybn|\bubojni|Warzywniak:warzyw|\bowoc|\bstragan|\bbazar|Delikatesy:delikates|Sklep spożywczy:spozyw|\bmarket\b(?!.*(bud|meb))|minimarket|mini market|\bkiosk|\bhipermark|\bsupermark|monopol|\balkohol|\bwinoteka|Nabiał:\bnabial|\bserowar
# fryzjer
Fryzjer (Booksy):booksy|Jean Louis David:jean louis|Versum:\bversum|Moment.pl:\bmoment pl|Fryzjer:fryzj|barber|\bhair|\bstrzyz|salon wlos|Kosmetyczka:kosmetycz|\bnails?\b|\bpaznok|\bbrwi|\bmanicur|depilac|\bday spa|salon urody|beauty (bar|salon|studio)
# darowizny
Siepomaga:siepomaga|Zrzutka.pl:zrzutka|Pomagam.pl:\bpomagam pl|Ratujemy Zwierzaki:ratujemy ?zwierz|WOŚP:\bwosp\b|Patronite|Tipply:\btipply|Zbiórka:\bfundacj|\bcaritas|\bpck\b|ocalone ?lapki|\bschronisk
# siłownia
Zdrofit|CityFit|Just Gym:just ?gym|McFit|Well Fitness:well ?fitness|Calypso:\bcalypso fit|Xtreme Fitness|Fabryka Formy|Smart Gym:smart ?gym|Energy Fitness|My Fitness Place|Herkules:\bherkules (klasyk|gym|silown|fit)|Benefit Systems:multisport|benefit systems|Siłownia:\bfitness|\bsilowni|\bgym\b|crossfit|\bkulturyst
# opłaty
Opłaty bankowe:\boplaty bankowe|Podatek od odsetek:\bpodatek od odsetek
# raty
Kredyt ratalny:kredyt ratalny|splata (raty|kredytu)|\braty? kredyt
# usługi
5àSec:5 ?a ?sec|Pralnia:\bpraln|Usługi:\bgrawer|\bksero|\bdrukarni|\bpunkt ksero|\bslusar|dorabianie klucz|\bfotograf|\bfoto (stud|zakl)|\bnotari|\bserwis (tel|gsm|komp|rower)
# ubezpieczenia
PZU:\bpzu\b|Warta:\btuir warta|warta s|Ergo Hestia:hestia|Link4:\blink ?4\b|Allianz|Generali:\bgenerali\b|UNIQA|Compensa|Ubezpieczenie:ubezpiecz
# chemia i kosmetyki
Rossmann:rossman|Hebe:\bhebe\b|Super-Pharm:super ?pharm|Sephora:sephora|Douglas:douglas|Natura:drogeri\w* natur|natura sp|Kontigo|Jasmin:drogeri\w* jasm|DM:\bdm drog|Notino:notino|Yves Rocher|Bath & Body Works:bath (& )?body|The Body Shop|Ziaja:\bziaja|Inglot:\binglot|Kiko:\bkiko mil|L’Occitane:occitane|Rituals:\brituals|Cosibella|Ezebra|Cocolita|Lush:\blush\b|Drogeria:drogeri|perfumer
# zwierzęta
Maxi Zoo|Kakadu:\bkakadu|Zooplus|Zooart|Aquael Zoo|Super Zoo|Apetete|Fera:\bfera pl|Telekarma|Sklep zoologiczny:zoolog|weteryn|\blapk[ai]\b|\bvet\b|\blecznica zw
# zdrowie i suplementy
DOZ Apteka:\bdoz\b|Gemini:apteka gemini|gemini apt|Ziko:\bziko\b|Cefarm|Dr. Max:dr max|drmax|Super Apteka|Apteka Melissa:melissa|Ostrovit|SFD:\bsfd\b|WK Sklep:wk ?sklep|KFD:\bkfd\b|Body Pak:\bbody ?pak|Medicover|LUX MED:lux ?med|Enel-Med:enel ?med|Diagnostyka:diagnostyk|ALAB:\balab\b|Synevo|Damiana:centrum dami|POLMED|Znany Lekarz:znany ?lek|Vision Express|Optyk:\boptyk|\boptic|Fielmann|Apteka:aptek|\bpharm|\blekarz|\blekarsk|\bprzychod|\bklinik|\bzzoz\b|\bsp zoz|\bszpital|dentyst|stomatol|ortodon|\bdental|fizjoter|rehabilit|psycholog|psychoter|\bmedycz|laborator
# dom i ogród
IKEA:\bikea\b|Castorama|Leroy Merlin:leroy|OBI:\bobi\b|Bricoman|Bricomarché:bricomarc|PSB Mrówka:mrowka|Jula:\bjula\b|Jysk:\bjysk\b|Pepco|Action:\baction (pol|\d|w)|Dealz|TEDi:\btedi\b|KiK:\bkik tex|\bkik \d|Agata Meble:agata mebl|agata s|Black Red White:black red|\bbrw\b|Abra Meble:\babra mebl|Homla|Duka:\bduka\b|Home & You:home ?(&|and)? ?you|Westwing|Komfort:\bkomfort (s|lazi)|Vox Meble:\bvox (mebl|s)|Flying Tiger:flying tiger|Søstrene Grene:sostrene|Merkury Market:merkury mark|Majster:\bmajster|Kwiaciarnia:kwiac|\bkwiaty|florist|poczta kwiat|Sklep budowlany:budowlan|\bogrodnicz|\bmebl|Szkółka roślin:szkolk\w* rosl
# ubrania i dodatki
Zara:\bzara (pol|\d|home|w|sp)|^ zara $|H&M:\bh ?&? ?m (hennes|\d|pol|sp)|hennes|^ h ?& ?m $|Reserved|Mohito:\bmohito|Sinsay|House:\bhouse (brand|\d|lpp)|Cropp:\bcropp|LPP:\blpp s|4F:\b4f\b|Medicine:\bmedicine (sp|\d|wear)|^ medicine $|C&A:\bc ?& ?a\b|Bershka|Pull & Bear:pull ?(&|and) ?bear|Stradivarius|Massimo Dutti|Mango:\bmango (tr|sp|mng)|Primark|TK Maxx:tk ?maxx|Half Price:half ?price|New Yorker|Orsay:\borsay|Greenpoint|Vistula|Bytom:\bbytom s|Wólczanka|Lancerto|Ochnik|Wittchen|CCC:\bccc\b|eobuwie|Modivo|Deichmann|Zalando|Answear|Vinted|About You|Nike:\bnike\b|Adidas|Puma:\bpuma (pol|sp|se)|Peek & Cloppenburg:peek|Van Graaf|Apart:\bapart (sp|biz)|W. Kruk:\bw kruk|YES:\byes biz|Triumph:\btriumph int|Esotiq|Calzedonia|Intimissimi|Tezenis|Gatta:\bgatta\b|Levi’s:\blevi ?s|Lacoste|Uniqlo|Eurobut|Kazar|Gino Rossi|Butik:\bbutik|Second hand:second ?hand|\blumpeks|Szewc i krawiec:\bszewc|\bkrawie
# sport i auto
Decathlon|Go Sport:go sport|Intersport|Martes Sport|Sizeer|Sport Direct:sports? ?direct|Norauto|Inter Cars|Feu Vert|Auto części:auto ?czesc|\bmyjni|wulkaniz|\bopony|stacja kontroli|Basen:\bbasen|\baquapark|Biegi i zawody:runmagedd|\b(pol)?maraton|\bdatasport|\bsurvival race|\bbiegi? (uliczn|gorsk|niepodl)
# książki
Empik:\bempik\b|Świat Książki:swiat ?ksiaz|Bonito:\bbonito\b|Tania Książka:tania ?ksiaz|Tantis|Matras:ksieg\w* matras|Księgarnia:ksiegar|\bantykwar
# gry planszowe
Rebel:\brebel (pl|sp|cen)|\brebel$|Planszostrefa|Gry planszowe:planszow
# elektronika
Media Expert:media ?expert|\bterg\b|RTV Euro AGD:rtv ?euro|\beuro ?net (pl|sp|\d)|Media Markt:media ?markt|x-kom:\bx ?kom\b|Komputronik|Morele|Neonet|iSpot:\bispot|Cortland|al.to:\bal to\b|Samsung:\bsamsung
# hobby i zabawki
Smyk:\bsmyk\b|LEGO:\blego\b|Toys4Boys|Kopalnia zabawek:zabawk
# rozrywka
Cinema City|Multikino|Helios:\bhelios\b|Kinoteka|Kino:\bkino\b|Teatr:\bteatr|\bmuzeum|\bfilharmon|\bopera\b|\bzoo (war|wro|kra|poz)|eBilet:\bebilet|Going:\bgoing ap|Ticketmaster|Bilety24:bilety ?24|Netflix|Spotify|HBO Max:\bhbo|Disney Plus:disney|Steam:steam ?p?o?w?e?r?e?d?|YouTube Premium:youtube|PlayStation:playstation|Zwiedzanie i pamiątki:pamiatk|kopalni\w* (soli|zlota)|\bskansen|\bfan ?store|Fortuna:fortuna (onl|pl\b)|\bsts\b|totalizator|\blotto\b
# przesyłki
InPost:\binpost|paczkomat|DPD:\bdpd\b|DHL:\bdhl\b|Poczta Polska:poczta pol|\bup warsz|Orlen Paczka:orlen paczk|Furgonetka|GLS:\bgls pol|UPS:\bups pol|FedEx
# paliwo
Orlen:\borlen\b|BP:\bbp\b|Shell:\bshell\b|Circle K:circle ?k|Lotos:\blotos\b|MOL:\bmol (pol|\d|stac)|Moya:\bmoya\b|Amic:\bamic\b|AVIA:\bavia\b|Stacja paliw:stacj\w* pal
# transport
Uber|Bolt:\bbolt\b|FREENOW:free ?now|Traficar|Panek:\bpanek (s|car)|Dott:\bdott\b|Lime:\blime (rid|\*)|Tier:\btier mob|ZTM:\bztm\b|MPK:\bmpk\b|MPSA:\bmpsa\b|Jakdojade|SkyCash:sky ?cash|moBILET:\bmobilet|PKP Intercity:intercity|\bpkp\b|Koleje Mazowieckie:koleje|Polregio|FlixBus|Parking:\bparking|parkomat|\bparkow|\btaxi\b|\btaks|Autostrada:autostr|\betoll|Ryanair|Wizz Air:wizz|LOT:\blot polish|pll lot
# telefon
Play:\bp4\b|\bplay (sp|mob)|Orange:orange (pol|flex)|Plus:polkomtel|T-Mobile:t ?mobile|Vectra|UPC:\bupc\b|Netia|Nju:\bnju\b|Mobile Vikings
# prąd
E.ON:\be on\b|PGE:\bpge\b|Tauron|Enea:\benea\b|Energa:\benerga\b|Pstryk:\bpstryk|PGNiG:\bpgnig|Veolia`;
  let PL = null; const pmemo = new Map(), pflat = n => ' ' + flat(n).replace(/[^a-z0-9&]+/g, ' ').trim() + ' ';
  // wiersz „Nazwa:a|b” ma kilka wzorów; kawałek bez wielkiej litery na początku należy do poprzedniej nazwy
  function places() {
    let k = ''; const L = []; for (const row of SHOPT.split('\n')) { if (row[0] === '#') { k = row.slice(2); continue; } let depth = 0, cur = ''; const P = []; for (const c of row) { if (c === '(') depth++; if (c === ')') depth--; if (c === '|' && !depth) { P.push(cur); cur = ''; } else cur += c; } P.push(cur);
      for (const p of P) { const m = /^(\p{Lu}[^:]*|[a-z0-9][^:\\]*(?=:)|\d\p{Lu}|eobuwie|x-kom)(?::(.+))?$/u.exec(p); if (m && !/^\\/.test(p)) L.push({ n: m[1], k, w: [m[2] || '\\b' + pflat(m[1]).trim()] }); else L.at(-1).w.push(p); } }
    return L.map((q, i) => ({ n: q.n, k: q.k, f: pflat(q.n).trim(), g: GENW.has(q.n), r: new RegExp(q.w.join('|')) }));
  }
  // nazwy ogólne: rodzaj znam, ale zostawiam nazwę z wyciągu
  const GENW = new Set(['Piekarnia', 'Cukiernia', 'Gofry', 'Waffle', 'Automat z przekąskami', 'Butik', 'Zwiedzanie i pamiątki', 'Kebab', 'Sushi', 'Ramen', 'Pizzeria', 'Pierogarnia', 'Kawiarnia', 'Bubble tea', 'Lokal gastronomiczny', 'Sklep mięsny', 'Warzywniak', 'Delikatesy', 'Sklep spożywczy', 'Nabiał', 'Mleczarnia', 'Fryzjer', 'Kosmetyczka', 'Zbiórka', 'Pralnia', 'Usługi', 'Ubezpieczenie', 'Drogeria', 'Apteka', 'Optyk', 'Sklep zoologiczny', 'Kwiaciarnia', 'Sklep budowlany', 'Szkółka roślin', 'Second hand', 'Szewc i krawiec', 'Auto części', 'Siłownia', 'Biegi i zawody', 'Basen', 'Księgarnia', 'Gry planszowe', 'Kopalnia zabawek', 'Kino', 'Teatr', 'Stacja paliw', 'Parking', 'Zakłady Mięsne', 'Stara Pączkarnia', 'Dobra Pączkarnia', 'U Lodziarzy', 'Fortuna', 'Bar Mleczny']);
  function place(n) {
    n = String(n || ''); if (pmemo.has(n)) return pmemo.get(n); PL ||= places(); const f = pflat(n), c = f.trim();
    const all = PL.filter(q => q.r.test(f)), h = all.find(q => !q.g) || all[0] || c.length > 7 && / /.test(c) && PL.find(q => !q.g && q.f.startsWith(c)), v = h ? { n: h.g ? '' : h.n, k: h.k } : null; pmemo.set(n, v); return v;
  }
  return { place, nice, deposit, read, mute, muted, kindT, type0, label, type, kind: kindOf, food, tech, net, size, line, nameless, split, types: [...new Set(R.map(t => t[0]))] };
})();
if (typeof module !== 'undefined') module.exports = Slownik;
