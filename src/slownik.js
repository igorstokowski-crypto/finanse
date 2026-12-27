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
ciasto i ciastka: papita|herbatnik|biszk|delisana|ciast|cias |babka|panettone|la gran|colomba|rurka|drozdz|mini pacz|rogal|wisnia ciast|panc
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
serek: serek|danio|almette|ekolukta|president serek|ser sniad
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
inne ryby: ryb|pstrag|makrel|kapitansk|surimi|krewet|ab komand
kabanosy: kaban|kab |tarcz kab
parówki: parow|paro |tarcz par
boczek: boczek|boczk
pasztet: pasz
kiełbasa: kiel z|kiel zyw|kielb|kielbas|morliny kiel|kiel [a-z]* ?kur|frankfurt
wątróbka: watrob
mięso mielone: miel|mielon|m miel|m mielon|mieso miel|mieso kot|mie kot|kebab|nazar
wędlina drobiowa: szy\\w* (?:\\w+ )*(?:z ?)?(?:drob|kur|ind|fil)|szy\\w* \\w*zind|szynk\\w* (?:\\w+ )*indyk|fil\\w* (?:\\w+ )*(?:wedz|piecz|gotow|parz)|filet duda|file pie|kurc got|kurcz got|piers pie|krakus fil|std filet z ?ind|pole drob|poledw\\w* drob|filet gotow
szynka i wędliny: szy|krajanka|mortadel|poled\\w* sopoc|pastrami|vitello|krakowsk|kaszubsk|twoj smak|carpacc|schab ?z ?wedz|hiszp|schab szy|sznycel z szyn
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
  const BRANDS = 'Activia|ActivLab|Allnutrition|Almette|Alpro|Aviko|Bakalland|Bakello:bakel|Bakoma:bakom|Bobovita:bobov|Bounty|Coca-Cola:coca (?:cola )?|Coca-Cola:coc cola |Coca-Cola:coke |Celiko|Balla|Delikate:delik|Coppini|Danio|Dawtona|Decomoreno|Delecta|Delisana|Delikate:deli |Delikate:del |Dobroński|Dr Pepper|Dr. Oetker:(?:dr )?oet|Duda:dud|Dzik|Emporio|Fanta:fanta(?!s)|Fig and|FitKing|Fitos|Fizz Up|Foxy|Fruvita:fruv|Galbani:galb|Garwolin|Gellwe|Go Active:go ?act|Halls|Eurowafel|Słodki Kubek|Słodka Chwila|Kraina Zdrowia:krain[a-z]* zdrow|Goong|Goplana|Good Mood|GoVege:go ?vege|GoVege:gv |Grześki|Gusto Bello:gus|Haribo|Heidi|Heinz|Helcom|Helio|Hellena:hell|Herbapol|Hoop|Hortex|Iglotex|Inka|Jamar|Kamis|Karmi|Kinder|Kinder:kindek|Knoppers|Konecki|Kotányi:kotany|Kotlin|Kozel|Krakus|Krasnystaw:krasnyst|Kri Kri:kri ?kri|Kubuś|Kucharek|Kupiec|Lajkonik:lajk|Lay’s:lays|Lindahls:lind[ah]|Lion|Lipton|Lisner|Lovege|Lubella|Ludwik|Lurpak|Łaciate:laciat|Łowicz|Magnesia|Magnum:magn|Maeva|M Milc:m milc|Mars|Melvit|Mentos|Milka|Milky Way|Mlekovita|Mleczna Dolina:mleczarnia dol|Monster|Monte|Morliny:morl|Müller:muller|Naturalsi|Nestlé:nest[l ]|Nick’s:nicks |Nick’s:nic |Nimm2|Olewnik|Orbit|Oshee|Oven Baked:oven bak|Pan Ducado|Pepsi|Pilos|Milbona|Mleczna Dolina|Vemondo|Snack Day|Persil|Perwoll|Piątnica:piat|Plusssz:plus+z|President|Princessa|Prince Polo|Pringles|Prymat|Pudliszki:pudl|Queen|Rama|Red Bull:red ?bull|Regina|Robico|Rycki|Sante|Sawi|Schogetten:schoget|Schweppes:schw|Sierpc|Skittles:skitt|Snickers|Sokołów|Sprite|Szamamm|Tao Tao|Tarczyński:tarcz|Tesori|Tic Tac|Tiger|Toffifee|True Dates|Twix|Tymbark:tymb|Valio|Velvet|Virtu|Vitanella:vitan|Wedel|Werther’s:werther|Winiary|Winterfresh|Wital|Włocławek:wlocl|Yopro:yo ?pr ?o|Zott|Żywiec:zywiec(?!k)|Wysoka Grzęda:wysoka grz|4Move:4 move|Nestea|Isoactive:iso ?active|Mirinda|Felce Azzurra|Neptun|Papita|M&M’s:m m (?!i)|M&M’s:mm |Milla|Basia:basia|Diamant|7 Days'.split('|').map(b => { const [n, k] = b.split(/:(.*)/); return [n, new RegExp('(?<= )(?:' + (k || flat(n).replace(/[^a-z0-9]+/g, ' ').trim()) + ')(?:(?<=[a-z])[a-z]*)?')]; });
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
    ['dom i ogród', /stolik|ochronne|peltor|\bfiltr|wklad filtr|wloknin|odkamieniacz|sadzonk|ziemia |obornik|nasiona traw|\btraw[ay]|trawnik|maczka baz|malarsk|siatka scier|nasadek|nasadki|szpachl|grunt|dulux|farba|impregnat|retusz|paneli mebli|do gotowania|krzemionk|worki do odk|dywan|nawiewnik/],
    ['zwierzęta', /\b(psa|psy|psow|psie|pies|kota|koty|kotow|cats?|dog)\b|orijen|vet ?expert|vetfood|animonda|rocco|4vets|renalvet|hepatiale|dentidog|orozyme|hippovet|nefroloxan|porus one|over zoo|gryzak|holista|karma /],
    ['jedzenie', /\bbaton|protein bar|czekolad|musli|ciastk|\bkaw[ay] ziar|kawa |cukierk|zelki/],
    ['elektronika', /power ?bank|\bepos\b|listwa zasil|przejsciowk|adapter (hdmi|usb|siec)|stacja dok|dyskow|plyta glowna|karta graf|procesor|displayport|\bkvm\b|webcam|\betui|smarttag|tp-link|lamp(k)?a .*monitor|uchwyt do monitora|gofrownic|osuszacz|oczyszczacz pow|irygator|ekspresu|monitor skladu|galaxy watch|qoltec|logitech|oclean|elektryczna szczot|universalbrush|kierownica do gier|sluchawk|toster|opiekacz|suszark[ai] do wlos|prostownic|golark/],
    ['chemia i kosmetyki', /szampon|pasta do|do wlosow|wlosy|\bkrem|serum|zel do (myc|zmy|twarz)|balsam(?!ic)|mydlo|persil|\bplyn|\bprania|vanish|somat|prezerwatyw|cerko|pharmaceris|bioderma|uriage|nacomi|cetaphil|dapper|pomada|wcierka|woda (toal|termal|po gol|perf)|perfum|sciere?cz|scierka|scrub daddy|gabk|sidolux|ordinary|geek & gorg|karseell|fanola|emulsj|odplam|izopropanol|mellerud|derma ?(roller|stamp)|sol morsk|solo? morsk|\bblizny|filtrem spf|spf \d|do czyszczenia (kab|pow|kuch)|dezodorant|maszynk/],
    ['zdrowie i suplementy', /tablet(ek|ki)|kaps|\btabl\b|syrop|pastyl|witamin|magnez|omega|kolagen|kreatyn|creatine|elektrolit|electro|izoton|isoton|isoactive|activlab|aliness|\bkfd\b|zatoxin|gastrotuss|garda ?max|gardlo|gardla|inhalac|esoxx|schonkost|glyci|citrul|konkret |\bsis go|presoterap|drenaz|kompres|ortoped|poduszka pod szyje|dextro|dekstroz|olej ryb|siarka org|cisnieniomierz|termometr/],
    ['ubrania i dodatki', /skarpet|bokser|spodenk|spodni|shirt|\btank\b|bluza|kurtk|kapelusz|kaszkiet|czapk|szalik|okulary|wkladki|zapietk|klapki|kapcie|sneaker|obuwi|\bbuty|\bpasek|bizuteri|plecak|portfel|rekawic/],
    ['sport i auto', /rower|detk|wentyl|\bopon|\bkask|blotnik|ciezar|samochod|wycieraczk|poler|autosol|hydro flask|\bsaun|hantl|mata do/],
    ['hobby i zabawki', /maskotk|montessori|bal maskowy|puzzle|\blego|squishmallow|zabawk|\bdna\b/],
    ['rozrywka', /gra (pc|na pc|ps[45]|xbox|switch)|klucz aktyw|skyshowtime|netflix|spotify|hbo max|disney\+|\bbilet|multikin|kino(wy|we)?\b|koncert|playstation (plus|store)/],
    ['gry planszowe', /planszow|\bgr[ay] karcian|cudow swiata|\bcatan|\bdixit|carcassonne|splendor|monopoly|scrabble|\buno\b|\bgra\b/],
    ['książki', /ksiazk|sapkowski|e-?book|audiobook|komiks|\bpowiesc/],
    ['jedzenie', /yerba|miod|oliw[ay] |makaron|spaghetti|ciast|platki ows|kasza|kaszk|nasiona chia|orzech|\bsok\b|\bmaka |skrobia|cukier|ksylitol|erytrytol|pesto|krakers|ptasie|mleczko|\bocet|kurczak|fasol|komosa|ryz |siemie|len miel|kwasek|sol himal|soda ocz|frulove|vegelove|napoj|daktyl|kakao|panettone|pnettone|precelk|brownie|proteinow|rokitnik|kiszon|herbat|przypraw/],
    ['dom i ogród', /plytka|stelaz|siamp|zawor|\bmop|vileda|teleskop|bateria kuch|\bkran\b|prysznic|dafi|dzban|haczyk|gladz|mdf|tasma|szczotka|moskitier|recznik|kubek|patelni|garnek|butelka|kosz na|pojemnik|worki|workow|wentylator|poduszk|do spania|na oczy|na sen|sruby|sedes|welna stal|aerator|marker|pisak|lampa|lampk|wieszak|suszarka na|mocowania|ikea|zaslon|firan|posciel|koldr|narzedz|wiertar|epsom/]
  ];
  const net = n => { const s = flat(String(n || '')); if (tech(n) && !NET[0][1].test(s)) return 'elektronika'; const f = NET.find(([, re]) => re.test(s)); return f ? f[0] === 'jedzenie' ? ((k => /nasiona|\bchia|\blen |skrobia|\bmaka |yerba|fasol|miod|\bdania?\b/.test(s) ? 'suche i przyprawy' : k && !/^(inne|chemia|zwierz|zdrow|dom|ubran)/.test(k) ? k : 'suche i przyprawy')(kindOf(n))) : f[0] : food(n) ? kindOf(n) : ''; };
  // Kaufland dopisuje wagę do nazwy („Banany kg 0,910 KG”), a czasem zostaje z niej sama waga
  const nameless = n => /^Na wagę[:,]/.test(n);
  function line(l) {
    const n = String(l?.n || ''), a = n.match(/^(.*?)\s*(\d{1,2}[.,]\d{3}) ?kg$/i), b = !a && n.match(/^(.+?)\s+(\d{1,2}) ?[*x×] ?\d+[.,]\d\d$/); if (!a && !b) return l;
    if (b) return { ...l, n: b[1], q: +b[2] };
    return { ...l, n: a[1] || 'Na wagę' + (/^(mięso|warzywa)/.test(l.k || '') ? ': ' + l.k : ', bez nazwy'), q: +a[2].replace(',', '.') || l.q };
  }
  return { read, mute, muted, kindT, type0, label, type, kind: kindOf, food, tech, net, size, line, nameless, split, types: [...new Set(R.map(t => t[0]))] };
})();
if (typeof module !== 'undefined') module.exports = Slownik;
