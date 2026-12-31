const fill = (template, slots) =>
  template.replace(/\{(\w+)\}/g, (_, key) => (slots[key] ?? "").toString());

export function bandOf(rating) {
  if (rating >= 4.5) return 5;
  if (rating >= 3.5) return 4;
  if (rating >= 2.5) return 3;
  if (rating >= 1.5) return 2;
  return 1;
}

export function groupOf(genres) {
  const has = (id) => genres.includes(id);
  if (has(99)) return "documentary";
  if (has(16)) return "animation";
  if (has(27)) return "horror";
  if (has(878)) return "scifi";
  if (has(10752) || has(36)) return "war";
  if (has(10402)) return "music";
  if (has(80) || has(53) || has(9648)) return "crime";
  if (has(10749) && !has(28)) return "romance";
  if (has(35)) return "comedy";
  if (has(14)) return "fantasy";
  if (has(28) || has(12)) return "action";
  if (has(37)) return "western";
  return "drama";
}

const EN = {
  opener: {
    5: [
      "This is why I love movies.",
      "An absolute masterpiece, and I don't use that word lightly.",
      "I haven't stopped thinking about this since the credits rolled.",
      "Perfect. Not a single wasted frame.",
      "Instantly one of my all-time favourites.",
      "Every time I watch {title} I notice something new.",
      "Sat in silence for a good ten minutes after this one.",
      "I knew it was good. I didn't know it was this good.",
      "Cinema in its purest form.",
      "{title} deserves every bit of its reputation.",
      "This one rearranged something in my brain.",
      "I'm going to be insufferable about this for weeks.",
      "Some films you watch, some films happen to you. This happened to me.",
      "Five stars and I'd give it a sixth if I could.",
    ],
    4: [
      "Really, really good.",
      "Not perfect, but it got me.",
      "Much better than I expected going in.",
      "A genuinely great watch.",
      "This was a lot of fun and surprisingly moving.",
      "Solid from start to finish.",
      "I can see why people love {title}.",
      "Exactly what I was in the mood for.",
      "Very close to a favourite.",
      "Confident, sharp and memorable.",
      "Didn't expect to like this as much as I did.",
      "Great stuff. Already want to rewatch it.",
    ],
    3: [
      "Fine. Just fine.",
      "Good, not great.",
      "There's a better film somewhere inside this one.",
      "Enjoyable enough, but it didn't stick with me.",
      "Some great moments held together by a lot of okay ones.",
      "I liked it more than I didn't.",
      "Decent watch, a little forgettable.",
      "I wanted to love {title} more than I did.",
      "Half of it works really well. The other half drags.",
      "Watchable, a bit overhyped.",
    ],
    2: [
      "I really tried with this one.",
      "Not for me, unfortunately.",
      "Started strong and lost me halfway through.",
      "I can see what it was going for. It just doesn't get there.",
      "Disappointing, especially given the talent involved.",
      "Way too long for what it has to say.",
      "This felt like homework.",
      "I don't get the hype around {title}.",
    ],
    1: [
      "Genuinely one of the worst things I've sat through this year.",
      "I want those hours back.",
      "No.",
      "Impressively bad.",
      "I don't know who this was made for.",
      "Turned it off twice and came back out of stubbornness.",
    ],
  },
  aspect: {
    horror: {
      pos: [
        "The dread builds so slowly you barely notice until it's unbearable.",
        "Actually scary, which is rarer than it should be.",
        "I watched half of it through my fingers.",
        "The sound design alone deserves a medal.",
        "The last twenty minutes are pure nightmare fuel.",
      ],
      neg: [
        "Jump scares instead of atmosphere, every single time.",
        "Never managed to be scary, just loud.",
        "Once the monster shows up all the tension disappears.",
        "It mistakes gore for horror.",
      ],
    },
    comedy: {
      pos: [
        "I laughed so hard I had to pause it.",
        "Endlessly quotable.",
        "The jokes land and the heart sneaks up on you.",
        "Perfect comedic timing from the whole cast.",
        "Some of the funniest lines I've heard in years.",
      ],
      neg: [
        "Most of the jokes are in the trailer.",
        "I smiled twice and laughed zero times.",
        "The comedy feels about ten years out of date.",
        "Trying very hard to be funny and it shows.",
      ],
    },
    animation: {
      pos: [
        "Every frame looks like a painting.",
        "The animation is ridiculously detailed.",
        "Proof that animation is a medium, not a genre.",
        "Made me feel like a kid and an adult at the same time.",
        "The colours alone are worth the watch.",
      ],
      neg: [
        "Looks nice, but the story is paper thin.",
        "Gorgeous visuals in service of a very safe script.",
        "Felt more like a toy commercial than a story.",
      ],
    },
    scifi: {
      pos: [
        "Big ideas and it actually trusts the audience with them.",
        "The world-building is incredible without ever info-dumping.",
        "Hard sci-fi that still has a beating heart.",
        "The scale of this is breathtaking.",
        "One of those concepts I'll be chewing on for days.",
      ],
      neg: [
        "The concept is better than the execution.",
        "So busy explaining its rules that it forgets to be interesting.",
        "Cool premise, hollow characters.",
        "The third act collapses under its own ideas.",
      ],
    },
    fantasy: {
      pos: [
        "Completely transporting.",
        "The kind of world you want to live in for a while.",
        "Magical in the most literal way.",
        "Earnest, sweeping and sincere.",
      ],
      neg: [
        "Too much lore, not enough story.",
        "Pretty but weightless.",
        "It never made me believe in its world.",
      ],
    },
    action: {
      pos: [
        "The action is clear, inventive and genuinely thrilling.",
        "Some of the best set pieces I've seen in a long time.",
        "Every stunt feels real and that makes all the difference.",
        "Pure adrenaline from start to finish.",
        "Shot with such clarity you always know where everyone is.",
      ],
      neg: [
        "Shaky cam and fast cuts ruin every fight.",
        "Loud and long and somehow boring.",
        "The CGI gets in the way of every big moment.",
        "Two and a half hours of noise.",
      ],
    },
    crime: {
      pos: [
        "Tense the whole way through.",
        "The script is razor sharp.",
        "Every scene tightens the screw a little more.",
        "One of the best twists I didn't see coming.",
        "Morally messy in the best way.",
      ],
      neg: [
        "The mystery is obvious from the first act.",
        "Convoluted for the sake of it.",
        "The twist undoes everything that came before it.",
        "All style, no tension.",
      ],
    },
    romance: {
      pos: [
        "I'm a mess. A complete mess.",
        "The chemistry is off the charts.",
        "Romantic without ever being cheesy.",
        "Made me want to call someone I love.",
        "Quietly devastating.",
      ],
      neg: [
        "Zero chemistry between the leads.",
        "Every beat is predictable.",
        "Too sweet for its own good.",
      ],
    },
    war: {
      pos: [
        "Harrowing and necessary.",
        "It never glorifies what it shows, and that's what makes it hit so hard.",
        "The scale is overwhelming and the small moments hurt even more.",
        "History that feels urgent.",
      ],
      neg: [
        "Respectful to the point of being lifeless.",
        "Feels more like a history lesson than a film.",
        "It keeps telling me how to feel.",
      ],
    },
    documentary: {
      pos: [
        "Couldn't believe this was real.",
        "Fascinating from the first minute.",
        "Changed the way I think about the subject.",
        "Incredibly well researched and still totally gripping.",
      ],
      neg: [
        "Interesting subject, very flat telling.",
        "Feels like a long news segment.",
        "Too one-sided to be convincing.",
      ],
    },
    music: {
      pos: [
        "The music scenes gave me chills.",
        "I've had the soundtrack on repeat since.",
        "Pure joy, and the performances are electric.",
      ],
      neg: [
        "The songs are great, the film around them isn't.",
        "A playlist pretending to be a story.",
      ],
    },
    western: {
      pos: [
        "Dusty, mean and beautiful.",
        "Those landscapes are unreal.",
        "A western that knows exactly what it's doing.",
      ],
      neg: ["Slow without earning it.", "Gorgeous vistas, empty characters."],
    },
    drama: {
      pos: [
        "It understands people in a way very few films do.",
        "Quiet, patient and absolutely devastating.",
        "The writing feels so lived-in.",
        "Every character feels like a real person.",
        "It hurts in the best possible way.",
        "So much said in so few words.",
      ],
      neg: [
        "It's so serious it forgets to be interesting.",
        "The characters never felt real to me.",
        "Melodrama dressed up as depth.",
        "Slow for the sake of being slow.",
      ],
    },
  },
  craft: {
    pos: [
      "{director} is in complete control here.",
      "{director}'s direction is so precise it's almost unfair.",
      "{actor} gives a career-best performance.",
      "{actor} is magnetic in every scene.",
      "The cinematography is stunning.",
      "The score is doing so much heavy lifting, in the best way.",
      "The editing is a masterclass.",
      "Not a single performance hits a false note.",
      "The production design is incredible.",
      "The screenplay is airtight.",
      "Every shot is composed like a photograph.",
      "The pacing is perfect.",
      "Some of the best use of sound I've heard.",
    ],
    neg: [
      "{actor} deserved a much better script.",
      "Even {director} can't save the writing.",
      "The pacing is all over the place.",
      "The dialogue is painfully on the nose.",
      "It's at least thirty minutes too long.",
      "The ending feels rushed.",
      "The score never stops telling you what to feel.",
      "The tone shifts so much it gave me whiplash.",
      "It looks expensive and feels empty.",
    ],
    mid: [
      "{actor} is great, the movie around them is fine.",
      "Beautifully shot, but the story never quite comes together.",
      "The first hour is excellent. Then it loses the thread.",
      "Great performances, very ordinary script.",
      "{director} has done better, but this is still worth a look.",
    ],
  },
  context: {
    rewatch: [
      "Rewatched it and it's even better the second time.",
      "Every rewatch reveals something new.",
      "Holds up perfectly on a rewatch.",
      "Comfort rewatch number who knows.",
    ],
    rewatchDown: ["Didn't hold up on a rewatch as much as I hoped."],
    theater: [
      "Saw it in a packed theater and the crowd was electric.",
      "So glad I caught this on the big screen.",
      "Seeing this in IMAX was an experience.",
      "The theater was dead silent for the last act.",
    ],
    with: [
      "Watched it with {with} and we argued about it all the way home.",
      "Thanks {with} for finally making me watch this.",
      "{with} picked it and was right.",
    ],
    other: [
      "Better than {other}, if you ask me.",
      "Reminded me a lot of {other}, in a good way.",
      "I'd put it right next to {other}.",
      "Not quite at the level of {other}, but close.",
    ],
    late: [
      "Watched it way too late at night and regret nothing.",
      "Perfect Sunday afternoon movie.",
      "Ideal for a rainy night in.",
    ],
    first: [
      "Finally got around to it.",
      "Can't believe it took me this long to watch this.",
      "Crossed off my watchlist at last.",
    ],
  },
  closer: {
    5: [
      "Go watch it. Now.",
      "Essential viewing.",
      "Will be thinking about this one for a long time.",
      "A new favourite.",
      "Instant rewatch material.",
    ],
    4: [
      "Highly recommend.",
      "Definitely worth your time.",
      "Will be recommending this to everyone.",
      "Can't wait to see it again.",
    ],
    3: [
      "Worth a watch if you're curious.",
      "Not bad, not essential.",
      "Fine for a weeknight.",
    ],
    2: [
      "Can't really recommend it.",
      "Skip it unless you're a completist.",
      "Hope the next one is better.",
    ],
    1: ["Stay away.", "Life is too short.", "Avoid."],
  },
  line: {
    5: [
      "obsessed.",
      "i need to lie down",
      "they don't make them like this anymore",
      "the last shot. THE LAST SHOT.",
      "flawless. moving on with my life now (i am not)",
      "that's cinema, folks",
      "i'm not okay and that's fine",
      "core memory unlocked",
      "10/10 no notes",
      "excuse me while i rewatch this immediately",
      "everyone in this was cooking",
      "ok i get it now. i get it.",
      "how is this real",
    ],
    4: [
      "a really good time",
      "that ending though",
      "certified good movie",
      "loved this more than i thought i would",
      "solid. very solid.",
      "this rules",
      "ate",
      "the cast carried",
      "pretty great honestly",
      "it's giving masterpiece-adjacent",
    ],
    3: [
      "it was fine",
      "mid but in a cozy way",
      "some good parts",
      "watched it. it happened.",
      "decent, forgot it by the next day",
      "had potential",
      "ok",
      "3 stars feels right",
    ],
    2: [
      "not for me",
      "why is everyone so obsessed with this",
      "too long",
      "the trailer was better",
      "bored",
      "i tried",
    ],
    1: [
      "no thank you",
      "what did i just watch",
      "absolutely not",
      "worst movie i've seen in ages",
      "skip",
    ],
  },
  series: {
    5: [
      "One of the best shows ever made, no exaggeration.",
      "Every season tops the one before it.",
      "The finale is perfect. I'm not okay.",
      "I'd give up a lot to watch this for the first time again.",
      "Television doesn't get much better than this.",
    ],
    4: [
      "Took a few episodes to hook me, then I couldn't stop.",
      "Binged the whole thing in a weekend.",
      "A really strong show with only a couple of weak episodes.",
      "The cast is perfect and the writing keeps getting sharper.",
      "Comfort show status achieved.",
    ],
    3: [
      "Great first season, the rest is hit and miss.",
      "Fun to have on, not something I'll rewatch.",
      "Some brilliant episodes and a lot of filler.",
      "I liked it, but I'm not rushing back for more.",
    ],
    2: [
      "Gave it more episodes than it deserved.",
      "The pilot is the best part and it's all downhill from there.",
      "Should have been a movie.",
      "Lost me somewhere in the middle of season two.",
    ],
    1: [
      "Dropped it and I'm not going back.",
      "I don't understand how this got renewed.",
      "A slog from the first episode.",
    ],
  },
  seriesBits: {
    finished: [
      "Just finished it and I already miss these characters.",
      "Sticking the landing on a finale is so rare and this did it.",
      "That last episode wrecked me.",
    ],
    partway: [
      "Only {seasons} seasons in, but I'm hooked.",
      "Still watching and I have no idea where it's going.",
      "Halfway through and it keeps getting better.",
    ],
    dropped: [
      "Stopped after a few episodes. Might come back one day.",
      "Couldn't get past the first season.",
    ],
    binge: [
      "Watched it way faster than I should have.",
      "One more episode turned into the whole season.",
      "My sleep schedule didn't survive this.",
    ],
  },
};

const TR = {
  opener: {
    5: [
      "Başyapıt. Başka söze gerek yok.",
      "Uzun zamandır bu kadar etkilendiğim bir şey izlemedim.",
      "Jenerik bittiğinde öylece oturup kaldım.",
      "Tek bir gereksiz sahnesi yok.",
      "Favorilerim arasına anında girdi.",
      "Her izleyişte yeni bir detay yakalıyorum.",
      "Sinema dediğin bu.",
      "Beklentim yüksekti, fazlasıyla karşıladı.",
      "Aylardır kafamdan çıkmıyor.",
    ],
    4: [
      "Gerçekten çok iyiydi.",
      "Kusursuz değil ama beni yakaladı.",
      "Beklediğimden çok daha iyi çıktı.",
      "Baştan sona keyifle izledim.",
      "Neden bu kadar sevildiğini anlıyorum.",
      "Tam da istediğim gibi bir filmdi.",
      "Tekrar izlemek istiyorum şimdiden.",
    ],
    3: [
      "Fena değil, o kadar.",
      "İyi ama harika değil.",
      "Güzel anları var ama aklımda pek kalmadı.",
      "Yarısı çok iyi, yarısı uzuyor.",
      "Biraz abartılmış sanki.",
      "İzlenir ama unutulur.",
    ],
    2: [
      "Gerçekten denedim ama olmadı.",
      "Bana göre değilmiş.",
      "Güçlü başladı, ortalarda beni kaybetti.",
      "Bu kadar övülmesini anlamadım.",
      "Fazlasıyla uzun.",
      "Kadroya yazık olmuş.",
    ],
    1: [
      "Bu yıl izlediğim en kötü şeylerden biri.",
      "O saatleri geri istiyorum.",
      "Hayır.",
      "Kimin için çekildiğini merak ediyorum.",
    ],
  },
  aspect: {
    horror: {
      pos: [
        "Gerilim yavaş yavaş tırmanıyor, nefes aldırmıyor.",
        "Gerçekten korkutucu, bu çok nadir.",
        "Ses tasarımı inanılmaz.",
      ],
      neg: [
        "Atmosfer yerine sürekli ani korkutmalar.",
        "Hiç korkutmadı, sadece gürültülüydü.",
      ],
    },
    comedy: {
      pos: [
        "Kahkahadan durdurup durdurup izledim.",
        "Replikleri hâlâ tekrarlıyorum.",
        "Hem güldürüyor hem duygulandırıyor.",
      ],
      neg: [
        "Esprilerin çoğu fragmanda vardı zaten.",
        "İki kere gülümsedim, o kadar.",
      ],
    },
    animation: {
      pos: [
        "Her karesi bir tablo gibi.",
        "Animasyon olağanüstü detaylı.",
        "Hem çocuk hem yetişkin hissettirdi.",
      ],
      neg: ["Görseller güzel ama hikâye çok zayıf."],
    },
    scifi: {
      pos: [
        "Büyük fikirleri var ve izleyiciye güveniyor.",
        "Dünya kurgusu muazzam.",
        "Günlerce düşüneceğim bir fikir.",
      ],
      neg: [
        "Fikir güzel, uygulama zayıf.",
        "Kuralları anlatmaktan hikâyeye vakit kalmamış.",
      ],
    },
    fantasy: {
      pos: [
        "Bambaşka bir dünyaya götürdü.",
        "Büyülü, kelimenin tam anlamıyla.",
      ],
      neg: ["Çok fazla mitoloji, çok az hikâye."],
    },
    action: {
      pos: [
        "Aksiyon sahneleri nefes kesici.",
        "Son yılların en iyi aksiyon sekanslarından bazıları burada.",
        "Baştan sona adrenalin.",
      ],
      neg: [
        "Hızlı kurgu her dövüş sahnesini mahvediyor.",
        "Gürültülü, uzun ve nedense sıkıcı.",
      ],
    },
    crime: {
      pos: [
        "Baştan sona gergin.",
        "Senaryo jilet gibi.",
        "Sonu hiç beklemediğim gibi bağlandı.",
      ],
      neg: [
        "Gizem daha ilk yarıda belli oluyor.",
        "Sırf karışık olsun diye karışık.",
      ],
    },
    romance: {
      pos: [
        "Mahvoldum, tamamen mahvoldum.",
        "Oyuncular arasındaki uyum inanılmaz.",
        "Sessiz sedasız yıkıcı.",
      ],
      neg: ["Başroller arasında hiç kimya yok.", "Her şey tahmin edilebilir."],
    },
    war: {
      pos: [
        "Sarsıcı ve gerekli bir film.",
        "Savaşı asla yüceltmiyor, o yüzden bu kadar etkili.",
      ],
      neg: ["Film değil tarih dersi gibi."],
    },
    documentary: {
      pos: [
        "Bunların gerçek olduğuna inanamadım.",
        "İlk dakikadan itibaren büyüleyici.",
      ],
      neg: ["Konu ilginç ama anlatım çok düz."],
    },
    music: {
      pos: [
        "Müzikli sahnelerde tüylerim diken diken oldu.",
        "Soundtrack'i hâlâ dinliyorum.",
      ],
      neg: ["Şarkılar güzel, film değil."],
    },
    western: {
      pos: ["O manzaralar inanılmaz.", "Tozlu, sert ve çok güzel."],
      neg: ["Hak etmeden yavaş."],
    },
    drama: {
      pos: [
        "İnsanı bu kadar iyi anlatan film az bulunur.",
        "Sakin, sabırlı ve yıkıcı.",
        "Karakterlerin hepsi gerçek insanlar gibi.",
        "Çok az sözle çok şey anlatıyor.",
      ],
      neg: [
        "O kadar ciddi ki ilginç olmayı unutmuş.",
        "Karakterler bana hiç gerçek gelmedi.",
        "Derinlik kılığına girmiş melodram.",
      ],
    },
  },
  craft: {
    pos: [
      "{director} her şeyi kusursuz kontrol ediyor.",
      "{actor} kariyerinin en iyi performanslarından birini sergiliyor.",
      "{actor} her sahnede ekranı dolduruyor.",
      "Görüntü yönetimi büyüleyici.",
      "Müzikler filmi bambaşka bir yere taşıyor.",
      "Kurgu ders niteliğinde.",
      "Senaryo kusursuz.",
    ],
    neg: [
      "{actor} çok daha iyi bir senaryoyu hak ediyordu.",
      "{director} bile senaryoyu kurtaramamış.",
      "Temposu çok dengesiz.",
      "Diyaloglar fazla yapay.",
      "En az yarım saat kısa olabilirdi.",
      "Final aceleye gelmiş.",
    ],
    mid: [
      "{actor} harika ama film sıradan.",
      "Görsel olarak çok güzel ama hikâye toparlanamıyor.",
      "İlk saat mükemmel, sonra ipin ucu kaçıyor.",
    ],
  },
  context: {
    rewatch: [
      "Tekrar izledim, ikincide daha da iyi.",
      "Her izleyişte yeni bir şey keşfediyorum.",
      "Yıllar sonra tekrar izledim, hâlâ çok iyi.",
    ],
    rewatchDown: ["Tekrar izleyince ilk seferki etkiyi bırakmadı."],
    theater: [
      "Sinemada izlediğim için çok mutluyum.",
      "Dolu bir salonda izlemek ayrı bir deneyimdi.",
      "IMAX'te izlemeye kesinlikle değdi.",
    ],
    with: [
      "{with} ile izledik, eve kadar tartıştık.",
      "Sonunda izlettirdiği için {with}'e teşekkürler.",
    ],
    other: [
      "Bence {other} filminden daha iyi.",
      "Bana biraz {other} filmini hatırlattı.",
      "{other} ile aynı rafa koyarım.",
    ],
    late: [
      "Gece yarısı izledim, hiç pişman değilim.",
      "Pazar öğleden sonrası için ideal.",
    ],
    first: [
      "Sonunda izleyebildim.",
      "Bu kadar geç izlediğime inanamıyorum.",
      "İzleme listemden nihayet çıktı.",
    ],
  },
  closer: {
    5: [
      "Mutlaka izleyin.",
      "Herkesin izlemesi gereken bir film.",
      "Yeni favorim.",
      "Uzun süre aklımdan çıkmayacak.",
    ],
    4: [
      "Kesinlikle tavsiye ederim.",
      "Vaktinize değer.",
      "Herkese önereceğim.",
    ],
    3: ["Merak ediyorsanız izleyin.", "Hafta içi akşamı için fena değil."],
    2: ["Pek tavsiye edemem.", "Çok merak etmiyorsanız geçin."],
    1: ["Uzak durun.", "Hayat çok kısa."],
  },
  line: {
    5: [
      "efsane.",
      "kelimeler yetmiyor",
      "o son sahne...",
      "sinema budur",
      "iyi ki izlemişim",
      "kusursuz",
      "ağladım, utanmıyorum",
      "favorilerime ekledim, tartışmaya kapalıdır",
    ],
    4: [
      "çok iyiydi",
      "o final ama",
      "beklediğimden iyi",
      "keyifle izledim",
      "kadro harika",
      "tavsiye ederim",
    ],
    3: [
      "idare eder",
      "fena değil",
      "izlendi, bitti",
      "güzel anları var",
      "biraz uzun",
    ],
    2: [
      "bana göre değil",
      "neden bu kadar övülüyor anlamadım",
      "sıkıldım",
      "fragmanı daha iyiydi",
    ],
    1: ["asla", "ne izledim ben", "vakit kaybı"],
  },
  series: {
    5: [
      "Gelmiş geçmiş en iyi dizilerden biri, abartmıyorum.",
      "Her sezon bir öncekini geçiyor.",
      "Final kusursuz. Hâlâ etkisindeyim.",
      "Hafızamı silip baştan izlemek isterdim.",
    ],
    4: [
      "Birkaç bölüm sonra kendini izletiyor, sonra bırakamıyorsun.",
      "Bir hafta sonunda bitirdim.",
      "Oyuncu kadrosu mükemmel, senaryo giderek güçleniyor.",
    ],
    3: [
      "İlk sezonu harika, sonrası inişli çıkışlı.",
      "Arka planda açık kalabilecek bir dizi.",
      "Çok iyi bölümleri var ama dolgu da çok.",
    ],
    2: [
      "Hak ettiğinden fazla bölüm verdim.",
      "Pilot bölümü en iyisiydi, sonrası hep düşüş.",
      "Film olsa daha iyi olurdu.",
    ],
    1: ["Bıraktım, dönmeyeceğim.", "İlk bölümden itibaren işkence."],
  },
  seriesBits: {
    finished: [
      "Yeni bitirdim, karakterleri şimdiden özledim.",
      "Finali bu kadar iyi bağlamak çok nadir.",
      "Son bölüm beni bitirdi.",
    ],
    partway: [
      "Daha {seasons}. sezondayım ama bağımlı oldum.",
      "Hâlâ izliyorum, nereye gittiğini hiç bilmiyorum.",
    ],
    dropped: [
      "Birkaç bölümden sonra bıraktım. Belki bir gün dönerim.",
      "İlk sezonu geçemedim.",
    ],
    binge: [
      "Olması gerekenden çok daha hızlı bitirdim.",
      "Bir bölüm daha derken sezon bitti.",
      "Uyku düzenim bu diziden sağ çıkmadı.",
    ],
  },
};

const BANK = { en: EN, tr: TR };

function sentence(random, bank, band, group, slots, used) {
  const pools = [];
  const polarity =
    band >= 4 ? "pos" : band <= 2 ? "neg" : random.chance(0.5) ? "pos" : "neg";
  pools.push(bank.aspect[group]?.[polarity] ?? bank.aspect.drama[polarity]);
  const craft = band === 3 ? bank.craft.mid : bank.craft[polarity];
  pools.push(
    craft.filter(
      (line) =>
        (!line.includes("{director}") || slots.director) &&
        (!line.includes("{actor}") || slots.actor),
    ),
  );
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const pool = random.pick(pools);
    if (!pool?.length) continue;
    const line = random.pick(pool);
    if (used.has(line)) continue;
    used.add(line);
    return fill(line, slots);
  }
  return null;
}

export function reviewText(random, options) {
  const { band, group, kind, language, length } = options;
  const bank = BANK[language] ?? EN;
  const slots = {
    actor: options.actor,
    director: options.director,
    other: options.other ? `"${options.other}"` : "",
    seasons: options.seasons,
    title: options.title,
    with: options.with,
  };
  if (length === "line") {
    let line = random.pick(bank.line[band]);
    if (options.style === "caps" && random.chance(0.5))
      line = line.toUpperCase();
    return line;
  }
  const used = new Set();
  const parts = [];
  if (kind === "series") parts.push(random.pick(bank.series[band]));
  else parts.push(fill(random.pick(bank.opener[band]), slots));

  const extra =
    {
      short: random.int(1, 2),
      medium: random.int(3, 4),
      long: random.int(5, 7),
    }[length] ?? 1;
  const context = [];
  if (options.rewatch)
    context.push(
      fill(
        random.pick(
          band >= 3 ? bank.context.rewatch : bank.context.rewatchDown,
        ),
        slots,
      ),
    );
  if (options.theater) context.push(random.pick(bank.context.theater));
  if (options.with && random.chance(0.6))
    context.push(fill(random.pick(bank.context.with), slots));
  if (options.other && random.chance(0.45))
    context.push(fill(random.pick(bank.context.other), slots));
  if (options.firstTime && random.chance(0.3))
    context.push(random.pick(bank.context.first));
  if (kind === "series") {
    if (options.finished && random.chance(0.6))
      context.push(random.pick(bank.seriesBits.finished));
    else if (options.dropped)
      context.push(random.pick(bank.seriesBits.dropped));
    else if (!options.finished && options.seasons)
      context.push(fill(random.pick(bank.seriesBits.partway), slots));
    if (options.binge && random.chance(0.5))
      context.push(random.pick(bank.seriesBits.binge));
  }
  if (random.chance(0.12)) context.push(random.pick(bank.context.late));

  const body = [];
  for (let i = 0; i < extra; i += 1) {
    const line = sentence(random, bank, band, group, slots, used);
    if (line) body.push(line);
  }
  const mixed = random.shuffle([
    ...body,
    ...context.slice(0, Math.max(1, Math.ceil(extra / 2))),
  ]);
  parts.push(...mixed);
  if (length !== "short" || random.chance(0.4))
    parts.push(random.pick(bank.closer[band]));
  let text = parts.join(" ");
  if (length === "long" && random.chance(0.5)) {
    const cut = Math.floor(parts.length / 2);
    text = `${parts.slice(0, cut).join(" ")}\n\n${parts.slice(cut).join(" ")}`;
  }
  if (options.style === "lower") text = text.toLowerCase();
  return text.slice(0, 7900);
}

const REPLY_EN = {
  agree: [
    "Exactly this.",
    "You put it into words perfectly.",
    "Couldn't agree more.",
    "This is the review.",
    "Yes!! The {detail} especially.",
    "Felt the same way, word for word.",
    "Glad I'm not the only one.",
    "Saying this louder for the people in the back.",
    "Okay this made me want to rewatch it tonight.",
  ],
  agreeLow: [
    "Thank you, I thought I was going crazy.",
    "Same, I just couldn't get into it.",
    "Finally someone said it.",
    "Agreed, it really drags.",
  ],
  disagree: [
    "Respectfully, I think you're way off on this one.",
    "I get it, but it really worked for me.",
    "Hard disagree, but I love the passion.",
    "Give it another shot someday, it grows on you.",
    "Interesting take. I had the opposite reaction.",
    "I was with you until the ending, which I loved.",
  ],
  disagreeLow: [
    "I liked it a lot less than you did, honestly.",
    "Really? I found it so overrated.",
    "Can't see it, sorry. It lost me early.",
    "Glad it worked for you, it really didn't for me.",
  ],
  question: [
    "Did you see it in a theater?",
    "Was it worth the hype?",
    "Is it okay to watch without knowing the original?",
    "How was the ending for you?",
    "Would you rewatch it?",
    "Is it scary? Asking for a friend (me).",
    "Should I watch it with subtitles or dubbed?",
  ],
  joke: [
    "The way I screamed at that one scene.",
    "Not me crying at 3am because of this.",
    "My watchlist is never going to recover from your reviews.",
    "This review has more structure than my whole life.",
    "Stars don't lie.",
  ],
  friend: [
    "@{friend} we need to watch this",
    "@{friend} this is the one I keep telling you about",
    "@{friend} adding this to our list",
    "@{friend} you're going to love this",
    "@{friend} look, someone else gets it",
  ],
  answer: [
    "@{name} yes, and it was so worth it.",
    "@{name} honestly yes, go for it.",
    "@{name} the ending is the best part, trust me.",
    "@{name} I'd say give it a try.",
  ],
};

const REPLY_TR = {
  agree: [
    "Aynen böyle.",
    "Çok güzel ifade etmişsin.",
    "Kesinlikle katılıyorum.",
    "Tam olarak bunu düşündüm.",
    "Özellikle o {detail} kısmı!",
    "Bir tek ben değilmişim.",
  ],
  agreeLow: [
    "Teşekkürler, deliriyorum sanmıştım.",
    "Aynı şekilde, bir türlü içine giremedim.",
    "Sonunda biri söyledi.",
  ],
  disagree: [
    "Kusura bakma ama bence çok haksızlık etmişsin.",
    "Anlıyorum ama bende çok iyi çalıştı.",
    "Hiç katılmıyorum ama tutkuna saygı duyuyorum.",
    "Bir gün tekrar dene, insanı içine çekiyor.",
  ],
  disagreeLow: [
    "Bende bu kadar etki bırakmadı açıkçası.",
    "Cidden mi? Bence çok abartılmış.",
    "Senin için işe yaradığına sevindim, bende olmadı.",
  ],
  question: [
    "Sinemada mı izledin?",
    "Bu kadar övülmeye değer mi?",
    "Final nasıldı sence?",
    "Tekrar izler misin?",
    "Altyazılı mı izlemeli?",
  ],
  joke: [
    "O sahnede bağırdığımı bir ben biliyorum.",
    "Gece üçte bunun yüzünden ağlayan ben.",
    "İzleme listem senin yorumların yüzünden hiç bitmeyecek.",
  ],
  friend: [
    "@{friend} bunu izlememiz lazım",
    "@{friend} sana anlattığım film bu",
    "@{friend} listemize ekliyorum",
    "@{friend} bak biri daha anlamış",
  ],
  answer: [
    "@{name} evet, kesinlikle değdi.",
    "@{name} bence izle, pişman olmazsın.",
    "@{name} final en iyi kısmı, güven bana.",
  ],
};

const DETAILS_EN = [
  "ending",
  "soundtrack",
  "last scene",
  "cinematography",
  "opening scene",
  "dinner scene",
  "score",
  "performances",
];
const DETAILS_TR = [
  "final",
  "müzik",
  "son sahne",
  "görüntü",
  "açılış sahnesi",
  "oyunculuk",
];

export function replyText(random, { kind, language, friend, name }) {
  const bank = language === "tr" ? REPLY_TR : REPLY_EN;
  const detail = random.pick(language === "tr" ? DETAILS_TR : DETAILS_EN);
  return fill(random.pick(bank[kind]), { detail, friend, name }).slice(0, 500);
}

const COMMENT_EN = [
  "Great list, adding half of these to my watchlist.",
  "So happy to see {title} on here.",
  "This is a perfect list.",
  "Saving this for later.",
  "No notes, this is flawless.",
  "{title} is such an underrated pick.",
  "Love this selection!",
  "You've got great taste.",
  "How did I not know about half of these?",
  "Taking this as my watchlist for the month.",
  "{title} at that spot? Bold. I respect it.",
  "Could add a few more but this is a great start.",
];
const COMMENT_TR = [
  "Harika liste, yarısını izleme listeme ekledim.",
  "{title} burada görmek çok güzel.",
  "Mükemmel bir liste.",
  "Kaydettim, sonra bakacağım.",
  "Zevkine hayran kaldım.",
  "{title} çok yerinde bir seçim.",
  "Bu ayın izleme listesi oldu bu.",
];

export function commentText(random, { language, title }) {
  const bank = language === "tr" ? COMMENT_TR : COMMENT_EN;
  return fill(random.pick(bank), { title }).slice(0, 2000);
}

const BIO_EN = [
  "Watching everything, one film at a time.",
  "Professional overthinker, amateur film critic.",
  "{fav} changed my life.",
  "Mostly {genre}, occasionally everything else.",
  "If it's slow and sad, I've probably seen it.",
  "Here for the {genre} and the snacks.",
  "Ratings are vibes. Reviews are feelings.",
  "Trying to watch 200 films this year.",
  "Film student. Opinions may change after a rewatch.",
  "Comfort show enjoyer.",
  "Binge-watcher, recovering.",
  "My watchlist is longer than my lifespan.",
  "Coffee, cinema, repeat.",
  "Will defend {fav} with my life.",
  "Logging so I remember.",
  "Subtitles on, phone off.",
  "Mostly TV these days. Send recommendations.",
  "The 4 star rating is a love language.",
  "Horror in October, rom-coms in December, chaos the rest of the year.",
  "Cinephile by night.",
];
const BIO_TR = [
  "Her şeyi izliyorum, sırayla.",
  "{fav} hayatımı değiştirdi.",
  "Çoğunlukla {genre}, bazen her şey.",
  "Puanlar ruh halime göre değişir.",
  "Bu yıl 200 film hedefi.",
  "Sinema öğrencisi.",
  "İzleme listem ömrümden uzun.",
  "Kahve, sinema, tekrar.",
  "{fav} için savaşırım.",
  "Unutmamak için kaydediyorum.",
  "Altyazı açık, telefon kapalı.",
  "Son zamanlarda daha çok dizi. Önerilere açığım.",
  "Gece sinemacısı.",
];

const GENRE_WORDS = {
  en: {
    18: "drama",
    35: "comedy",
    27: "horror",
    878: "sci-fi",
    28: "action",
    16: "animation",
    80: "crime",
    10749: "romance",
    53: "thrillers",
    14: "fantasy",
    99: "documentaries",
    36: "history",
    10752: "war films",
    9648: "mysteries",
    12: "adventure",
    10402: "musicals",
    37: "westerns",
    10751: "family films",
  },
  tr: {
    18: "dram",
    35: "komedi",
    27: "korku",
    878: "bilim kurgu",
    28: "aksiyon",
    16: "animasyon",
    80: "suç",
    10749: "romantik",
    53: "gerilim",
    14: "fantastik",
    99: "belgesel",
    36: "tarih",
    10752: "savaş",
    9648: "gizem",
    12: "macera",
    10402: "müzikal",
    37: "western",
    10751: "aile",
  },
};

export function genreWord(language, genre) {
  return (
    (GENRE_WORDS[language] ?? GENRE_WORDS.en)[genre] ??
    (language === "tr" ? "dram" : "drama")
  );
}

export function bioText(random, { language, favourite, genre }) {
  const bank = language === "tr" ? BIO_TR : BIO_EN;
  const options = bank.filter((line) => favourite || !line.includes("{fav}"));
  return fill(random.pick(options), {
    fav: favourite,
    genre: genreWord(language, genre),
  }).slice(0, 500);
}
