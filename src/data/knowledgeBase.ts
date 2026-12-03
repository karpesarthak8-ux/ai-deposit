import type { FarmerScenario, KnowledgeEntry } from "../lib/types.ts";

export const FARM_KNOWLEDGE_BASE: KnowledgeEntry[] = [
  {
    id: "kb-cotton-pink-bollworm",
    cropMr: "कापूस",
    cropEn: "Cotton",
    titleMr: "कापसावरील गुलाबी बोंडअळी नियंत्रण",
    titleEn: "Cotton Pink Bollworm Management",
    category: "Pest",
    season: "Kharif",
    symptomsMr:
      "कापसाची बोंडे पोखरलेली दिसतात, बोंडांवर बारीक छिद्रे पडतात, डोमकळ्या तयार होतात आणि आत गुलाबी रंगाची अळी आढळते.",
    symptomsEn:
      "Bored cotton bolls with entry holes, rosette flowers, damaged lint, and pink larvae inside green bolls.",
    solutionMr:
      "शेतात एकरी ४ ते ५ कामगंध सापळे (फेरोमोन ट्रॅप) लावावेत. पतंग दिसल्यास ५% निंबोळी अर्क किंवा प्रोफेनोफॉस + सायपरमेथ्रीनची फवारणी करावी.",
    dosageMr:
      "प्रोफेनोफॉस ५०% ईसी २ मिली प्रति लिटर पाणी किंवा इमामेक्टिन बेंझोएट ०.४ ग्रॅम प्रति लिटर पाण्यात मिसळून फवारणी.",
    precautionMr:
      "फवारणी सकाळी किंवा संध्याकाळी करावी. एकाच कीटकनाशकाची सतत फवारणी टाळावी आणि शेतातील डोमकळ्या वेचून नष्ट कराव्यात.",
    imagePath: "/src/assets/images/crop_cotton_bollworm_1796275180443.jpg",
  },
  {
    id: "kb-onion-purple-blotch",
    cropMr: "कांदा",
    cropEn: "Onion",
    titleMr: "कांद्यावरील जांभळा करपा (पर्पल ब्लॉच) रोग",
    titleEn: "Onion Purple Blotch Fungal Blight",
    category: "Disease",
    season: "Rabi / Late Kharif",
    symptomsMr:
      "कांद्याच्या पातीवर लांबट, जांभळट रंगाचे डाग दिसतात, पातीचे शेंडे पिवळे पडून वाळू लागतात आणि आर्द्र हवामानात डाग वेगाने वाढतात.",
    symptomsEn:
      "Elongated sunken purple-brown lesions on onion leaves with yellow halos and drying leaf tips.",
    solutionMr:
      "पातीवर डाग दिसताच मॅन्कोझेब किंवा टेब्युकोनॅझोल या बुरशीनाशकाची चिकट द्रावणासह (स्टीकर) फवारणी करावी आणि पाण्याचा निचरा सुधारावा.",
    dosageMr:
      "मॅन्कोझेब ७५% WP २.५ ग्रॅम किंवा टेब्युकोनॅझोल १.५ मिली प्रति लिटर पाणी + ०.५ मिली स्टीकर मिसळून फवारणी.",
    precautionMr:
      "दव किंवा पाऊस असताना फवारणी करू नये. अतिरिक्त नत्र खतांचा वापर टाळावा.",
    imagePath: "/src/assets/images/crop_onion_blight_1796275180674.jpg",
  },
  {
    id: "kb-tomato-leaf-curl",
    cropMr: "टोमॅटो",
    cropEn: "Tomato",
    titleMr: "टोमॅटो पर्णगुच्छ व पांढरी माशी नियंत्रण",
    titleEn: "Tomato Leaf Curl Virus & Whitefly Vector",
    category: "Disease",
    season: "All Seasons",
    symptomsMr:
      "टोमॅटोची नवीन पाने वरच्या बाजूला वाकडी व गोळा झालेली दिसतात, पानांच्या शिरा पिवळसर पडतात आणि झाडाची वाढ खुंटते.",
    symptomsEn:
      "Upward curling and crinkling of young tomato leaves, interveinal yellowing, stunted growth transmitted by whiteflies.",
    solutionMr:
      "रोगट झाडे त्वरित उपटून नष्ट करावीत. पांढऱ्या माशीच्या नियंत्रणासाठी शेतात पिवळे चिकट सापळे लावावेत आणि थायमेथॉक्समची फवारणी करावी.",
    dosageMr:
      "एकरी १० पिवळे चिकट सापळे; थायमेथॉक्सम २५% WG ०.४ ग्रॅम किंवा अ‍ॅसिटामिप्रिड ०.३ ग्रॅम प्रति लिटर पाण्यात फवारणी.",
    precautionMr:
      "रोपवाटिकेपासूनच नायलॉन जाळीचा वापर करावा आणि तणमुक्त शेत ठेवावे.",
    imagePath: "/src/assets/images/crop_tomato_leafcurl_1796275180791.jpg",
  },
  {
    id: "kb-soybean-yellow-mosaic",
    cropMr: "सोयाबीन",
    cropEn: "Soybean",
    titleMr: "सोयाबीन पिवळा मोझॅक विषाणू रोग",
    titleEn: "Soybean Yellow Mosaic Virus (YMV)",
    category: "Disease",
    season: "Kharif",
    symptomsMr:
      "सोयाबीनच्या पानांवर हिरव्या व पिवळ्या रंगाचे ठिपके (मोझॅक नक्षी) दिसतात, पाने आकसतात आणि शेंगा कमी लागतात.",
    symptomsEn:
      "Bright yellow mottling patches alternating with green tissue on soybean trifoliate leaves, reduced pod setting.",
    solutionMr:
      "रोग प्रसार करणाऱ्या पांढऱ्या माशीचे नियंत्रण करण्यासाठी इमिडाक्लोप्रिड किंवा थायमेथॉक्समची फवारणी करावी व पिवळे चिकट सापळे लावावेत.",
    dosageMr:
      "इमिडाक्लोप्रिड १७.८% SL ०.५ मिली किंवा निंबोळी तेल ३ मिली प्रति लिटर पाण्यात फवारणी करावी.",
    precautionMr:
      "तीव्र रोगग्रस्त झाडे शेतातून काढून गाडून टाकावीत जेणेकरून इतर झाडांवर प्रसार होणार नाही.",
    imagePath: "/src/assets/images/crop_soybean_mosaic_1796275182420.jpg",
  },
  {
    id: "kb-sugarcane-drip-fertigation",
    cropMr: "ऊस",
    cropEn: "Sugarcane",
    titleMr: "उसासाठी ठिबक सिंचन व विद्राव्य खत वेळापत्रक",
    titleEn: "Sugarcane Drip Fertigation Schedule",
    category: "Irrigation",
    season: "Suru / Adsali / Pre-seasonal",
    symptomsMr:
      "उसाची वाढ मंद असणे, पाने फिकट हिरवी पडणे, पाण्याचा ताण जाणवणे किंवा खतांचा अपव्यय होणे.",
    symptomsEn:
      "Slow sugarcane tillering, pale green leaves from nitrogen deficit, uneven moisture and fertilizer leaching.",
    solutionMr:
      "ठिबक सिंचनाद्वारे दर ८ दिवसांनी पाण्यात विरघळणारी खते (१९:१९:१९, १२:६१:०० आणि ०:०:५०) वाढीच्या टप्प्यानुसार द्यावीत.",
    dosageMr:
      "फुटवे अवस्थेत १९:१९:१९ एकरी ५ किलो आठवड्याला; वाढीच्या टप्प्यात युरिया व म्युरेट ऑफ पोटॅश टप्प्याटप्प्याने द्यावे.",
    precautionMr:
      "खत देण्यापूर्वी ठिबक नळ्या स्वच्छ पाण्याने धुऊन घ्याव्यात आणि खत दिल्यानंतर १५ मिनिटे साधे पाणी सोडावे.",
  },
  {
    id: "kb-pomegranate-oily-spot",
    cropMr: "डाळिंब",
    cropEn: "Pomegranate",
    titleMr: "डाळिंबावरील तेल्या (बॅक्टेरियल ब्लाइट) रोग नियंत्रण",
    titleEn: "Pomegranate Bacterial Blight (Telya)",
    category: "Disease",
    season: "Mrig / Hasta Bahar",
    symptomsMr:
      "फळे, पाने व फांद्यांवर तेलकट काळसर डाग पडतात, डागांभोवती पिवळसर कडा दिसतात आणि फळे तडकतात.",
    symptomsEn:
      "Water-soaked dark oily lesions on pomegranate fruits and leaves with yellow halos and fruit cracking.",
    solutionMr:
      "रोगट फांद्या कापून जाळून टाकाव्यात. कॉपर ऑक्सिक्लोराईड व स्ट्रेप्टोसायक्लिनची आलटून पालटून फवारणी करावी.",
    dosageMr:
      "कॉपर ऑक्सिक्लोराईड २.५ ग्रॅम + स्ट्रेप्टोसायक्लिन ०.२ ग्रॅम प्रति लिटर पाणी फवारणी.",
    precautionMr:
      "छाटणीनंतर बोर्डो पेस्ट (१०%) लावावी आणि बागेत हवा खेळती राहील याची काळजी घ्यावी.",
  },
  {
    id: "kb-grape-downy-mildew",
    cropMr: "द्राक्षे",
    cropEn: "Grapes",
    titleMr: "द्राक्षावरील केवडा (डाऊनी मिल्ड्यू) व्यवस्थापन",
    titleEn: "Grapevine Downy Mildew Control",
    category: "Disease",
    season: "October Pruning",
    symptomsMr:
      "पानांच्या वरच्या बाजूला तेलकट पिवळे डाग व खालील बाजूला पांढरी बुरशीची वाढ दिसते, घड कुजू लागतात.",
    symptomsEn:
      "Translucent yellow oil spots on upper grape leaf surface with white downy fungal growth underneath.",
    solutionMr:
      "ढगाळ वातावरणात आणि पावसाळी स्थितीत मेटॅलॅक्सिल + मॅन्कोझेब किंवा फॉसेटिल अल्युमिनियमची फवारणी करावी.",
    dosageMr:
      "रिडोमिल गोल्ड (मेटॅलॅक्सिल + मॅन्कोझेब) २.५ ग्रॅम प्रति लिटर किंवा सायमोक्सॅनिल + मॅन्कोझेब २.५ ग्रॅम प्रति लिटर.",
    precautionMr:
      "कॅनोपी व्यवस्थापन करून बागेत अतिरिक्त आर्द्रता साचू देऊ नये.",
  },
  {
    id: "kb-tur-wilt-pod-borer",
    cropMr: "तूर",
    cropEn: "Pigeon Pea (Tur)",
    titleMr: "तूर मर रोग व शेंगा पोखरणाऱ्या अळीचे नियंत्रण",
    titleEn: "Pigeon Pea Wilt & Pod Borer Management",
    category: "Pest",
    season: "Kharif",
    symptomsMr:
      "तुरीचे झाड अचानक कोमेजून वाळते आणि खोड चिरल्यास आत काळी रेषा दिसते; तसेच कळ्या व शेंगांवर अळी छिद्र पाडते.",
    symptomsEn:
      "Sudden wilting of pigeon pea plants with dark vascular browning and bored flowers/pods.",
    solutionMr:
      "मर रोगासाठी ट्रायकोडर्माची आळवणी करावी. शेंगा पोखरणाऱ्या अळीसाठी ५% निंबोळी अर्क आणि फ्लुबेंडामाईड किंवा क्लोरॅनट्रानिलिप्रोलची फवारणी करावी.",
    dosageMr:
      "क्लोरॅनट्रानिलिप्रोल १८.५% SC ०.३ मिली प्रति लिटर पाणी किंवा ट्रायकोडर्मा १० ग्रॅम प्रति लिटर पाण्यात आळवणी.",
    precautionMr:
      "पिकांची फेरपालट करावी आणि पाण्याचा निचरा न होणाऱ्या जमिनीत तूर लावणे टाळावे.",
  },
  {
    id: "kb-wheat-rust-aphids",
    cropMr: "गहू",
    cropEn: "Wheat",
    titleMr: "गव्हावरील तांबेरा रोग व मावा कीड नियंत्रण",
    titleEn: "Wheat Rust & Aphid Control",
    category: "Pest",
    season: "Rabi",
    symptomsMr:
      "गव्हाच्या पानांवर नारिंगी किंवा तपकिरी रंगाचे पावडरसारखे ठिपके पडतात आणि ओंब्यांवर हिरवट मावा कीड जमा होते.",
    symptomsEn:
      "Orange-brown powdery pustules on wheat leaves and aphid colonies sucking sap from earheads.",
    solutionMr:
      "तांबेरा दिसताच प्रोपीकोनॅझोलची फवारणी करावी. मावा किडीसाठी थायमेथॉक्सम किंवा इमिडाक्लोप्रिड वापरावे.",
    dosageMr:
      "प्रोपीकोनॅझोल २५% EC १ मिली प्रति लिटर पाणी; माव्यासाठी थायमेथॉक्सम ०.३ ग्रॅम प्रति लिटर.",
    precautionMr:
      "फुलोऱ्याच्या आणि दाणे भरण्याच्या अवस्थेत पिकास पाण्याचा ताण पडू देऊ नये.",
  },
  {
    id: "kb-soil-iron-zinc-deficiency",
    cropMr: "सर्व पिके / जमीन",
    cropEn: "Soil & Micronutrients",
    titleMr: "चुनखडीच्या जमिनीतील लोह व जस्त कमतरता (पाने पिवळी पडणे)",
    titleEn: "Iron & Zinc Chlorosis in Calcareous Soils",
    category: "Nutrition",
    season: "All Seasons",
    symptomsMr:
      "झाडांची नवीन शेंड्याकडील पाने पिवळी पडतात पण शिरा हिरव्या राहतात, पानांचा आकार लहान होतो आणि वाढ मंदावते.",
    symptomsEn:
      "Interveinal chlorosis on young upper leaves with green veins due to high soil pH locking up iron and zinc.",
    solutionMr:
      "चिलेटेड फेरस (Fe-EDTA) व चिलेटेड झिंकची फवारणी करावी तसेच शेणखतात मुरवून फेरस सल्फेट जमिनीतून द्यावे.",
    dosageMr:
      "फवारणीसाठी चिलेटेड फेरस १ ग्रॅम + चिलेटेड झिंक ०.५ ग्रॅम प्रति लिटर पाणी; जमिनीतून एकरी १० किलो फेरस सल्फेट शेणखतासोबत.",
    precautionMr:
      "रासायनिक सूक्ष्म अन्नद्रव्ये उन्हात फवारू नयेत; सकाळी लवकर फवारणी केल्यास शोषण चांगले होते.",
  },
  {
    id: "kb-banana-sigatoka-drip",
    cropMr: "केळी",
    cropEn: "Banana",
    titleMr: "केळीवरील सिगाटोका करपा रोग नियंत्रण",
    titleEn: "Banana Yellow Sigatoka Leaf Spot",
    category: "Disease",
    season: "Monsoon / Winter",
    symptomsMr:
      "केळीच्या पानांवर पिवळसर रेषा पडून नंतर त्या तपकिरी व काळसर होतात, पाने करपल्यामुळे घडाचे वजन घटते.",
    symptomsEn:
      "Yellow streaks turning into necrotic brown-black spots along banana leaf margins reducing bunch weight.",
    solutionMr:
      "रोगट सुकलेली पाने कापून बागेबाहेर नष्ट करावीत व कार्बेन्डाझिम किंवा प्रोपीकोनॅझोलची फवारणी करावी.",
    dosageMr:
      "प्रोपीकोनॅझोल १ मिली किंवा अ‍ॅझोक्सिस्ट्रॉबिन + डायफेनकोनॅझोल १ मिली प्रति लिटर पाण्यात स्टीकरसह फवारणी.",
    precautionMr:
      "बागेत पाणी साचू देऊ नये व पालाश (पोटॅश) खताची मात्रा पूर्ण द्यावी.",
  },
  {
    id: "kb-pmfby-weather-advisory",
    cropMr: "पीक विमा व हवामान",
    cropEn: "Crop Insurance & Weather",
    titleMr: "अतिवृष्टी व अवकाळी पाऊस — पीक संरक्षण व विमा सूचना",
    titleEn: "Excess Rain Crop Protection & PMFBY Claim Steps",
    category: "Advisory",
    season: "Monsoon / Unseasonal Rain",
    symptomsMr:
      "अतिवृष्टी किंवा अवकाळी पावसामुळे शेतात पाणी साचून पिकाचे नुकसान होणे, शेंगा कुजणे किंवा पीक आडवे पडणे.",
    symptomsEn:
      "Waterlogging, lodging, or unseasonal rainfall damage requiring urgent drainage and 72-hour crop insurance notification.",
    solutionMr:
      "शेतातील अतिरिक्त पाण्याचा तात्काळ निचरा करावा. नुकसान झाल्यास ७२ तासांच्या आत पीक विमा अ‍ॅप (Crop Insurance App) किंवा टोल फ्री क्रमांक १४४४७ वर तक्रार नोंदवावी.",
    dosageMr:
      "पाणी निचरा झाल्यावर पिकाचा ताण कमी करण्यासाठी १३:००:४५ (पोटॅशियम नायट्रेट) ५ ग्रॅम प्रति लिटर फवारणी करावी.",
    precautionMr:
      "नुकसानग्रस्त पिकाचे फोटो व सर्व्हे क्रमांकाची कागदपत्रे तयार ठेवावीत आणि ७२ तासांची मुदत चुकवू नये.",
    fertilizerGuideMr:
      "पावसाच्या ताणानंतर १९:१९:१९ किंवा १३:००:४५ ची पर्णफवारणी केल्यास मुळे कार्यक्षम होऊन पीक लवकर सावरते.",
  },
  {
    id: "kb-npk-basal-topdress",
    cropMr: "खते व जमीन व्यवस्थापन",
    cropEn: "NPK Balanced Fertilizers",
    titleMr: "युरिया, डीएपी व पालाश (N:P:K) संतुलित खत वापर मार्गदर्शक",
    titleEn: "Balanced NPK (Urea, DAP, MOP) Soil Application Guide",
    category: "Nutrition",
    season: "Kharif / Rabi",
    symptomsMr:
      "खतांची मात्रा चुकीच्या वेळी दिल्याने पीक पिवळे पडणे, फुटवे कमी येणे, मुळांची वाढ खुंटणे किंवा खतांचा खर्च वाढूनही उत्पादन न वाढणे.",
    symptomsEn:
      "Imbalanced nitrogen, phosphorus, or potassium application causing poor root establishment, weak tillering, and low yield.",
    solutionMr:
      "पेरणीनंतर संपूर्ण स्फुरद (डीएपी किंवा सिंगल सुपर फॉस्फेट) व पालाश (म्युरेट ऑफ पोटॅश) पेरणीच्या वेळीच जमिनीत गाडून द्यावे. नत्रयुक्त युरिया खत मात्र पेरणी, फुटवे अवस्था व फुलोरा अशा २ ते ३ टप्प्यांत विभागून द्यावे.",
    dosageMr:
      "पेरणीस एकरी ५० किलो डीएपी + २५ किलो पोटॅश; ३० दिवसांनी व ५० दिवसांनी प्रत्येकी २५ ते ३० किलो युरिया कडूलिंब लेपित (Neem-coated) ओलाव्यात द्यावे.",
    precautionMr:
      "युरिया खत कोरड्या जमिनीवर फेकून देऊ नये; जमिनीत पुरेसा ओलावा असतानाच मातीआड करावे. स्फुरद व जस्त (झिंक) खते थेट एकत्र मिसळू नयेत.",
    fertilizerGuideMr:
      "जमीन तपासणी (Soil Health Card) नुसार १०:२६:२६ किंवा डीएपी + एमओपी बेसाल डोस म्हणून आणि युरिया स्प्लिट डोसमध्ये दिल्यास खत कार्यक्षमता ३०% वाढते.",
  },
  {
    id: "kb-water-soluble-npk",
    cropMr: "विद्राव्य खते (NPK)",
    cropEn: "Water-Soluble Foliar & Drip Fertilizers",
    titleMr: "१९:१९:१९, १२:६१:००, ०:५२:३४ व ०:०:५० विद्राव्य खत वापर वेळापत्रक",
    titleEn: "Stage-Wise Water-Soluble NPK Grades (19:19:19 to 0:0:50)",
    category: "Nutrition",
    season: "All Seasons",
    symptomsMr:
      "फुलगळ होणे, शेंगा किंवा फळांचा आकार लहान राहणे, वाढीच्या टप्प्यात अन्नद्रव्यांची कमतरता भासणे.",
    symptomsEn:
      "Flower drop, poor fruit/pod filling, and stage-specific nutrient stress during vegetative, flowering, and grain-filling phases.",
    solutionMr:
      "वाढीच्या अवस्थेनुसार पाण्यात विरघळणारी खते फवारणी किंवा ठिबक सिंचनाद्वारे द्यावीत: शाकीय वाढीसाठी १९:१९:१९, फुलधारणेपूर्वी १२:६१:००, फळ/दाणे भरताना ०:५२:३४ आणि पक्वतेसाठी ०:०:५० किंवा १३:००:४५ वापरावे.",
    dosageMr:
      "फवारणीसाठी प्रति लिटर पाण्यात ५ ग्रॅम (प्रति १५ लिटर पंपासाठी ७५ ग्रॅम) विद्राव्य खत मिसळावे; ठिबकमधून एकरी ४ ते ५ किलो आठवड्याला सोडावे.",
    precautionMr:
      "फवारणी सकाळी ९ च्या आत किंवा संध्याकाळी करावी. कॅल्शियम नायट्रेटसोबत स्फुरद (१२:६१:०० / ०:५२:३४) किंवा सल्फेट खते कधीही एकत्र मिसळू नयेत.",
    fertilizerGuideMr:
      "टप्पा १ (१५-३० दिवस): १९:१९:१९; टप्पा २ (फुलोरा पूर्व): १२:६१:००; टप्पा ३ (फळ/दाणे भरणे): ०:५२:३४ + बोरॉन; टप्पा ४ (पक्वता व वजन): ०:०:५०.",
  },
  {
    id: "kb-organic-biofertilizers",
    cropMr: "सेंद्रिय व जैविक खते",
    cropEn: "Organic & Bio-Fertilizers",
    titleMr: "शेणखत, गांडूळ खत व जीवाणू खते (रायझोबियम, पीएसबी) वापर सल्ला",
    titleEn: "FYM, Vermicompost & Biofertilizers (Rhizobium, PSB, Azotobacter)",
    category: "Nutrition",
    season: "Pre-Sowing / Sowing",
    symptomsMr:
      "रासायनिक खतांच्या अतिवापरामुळे जमीन कडक होणे, सेंद्रिय कर्ब कमी होणे आणि खते टाकूनही पिकाला न लागणे.",
    symptomsEn:
      "Hardened soil crust, declining organic carbon, and poor nutrient uptake from continuous chemical-only fertilization.",
    solutionMr:
      "मशागतीच्या वेळी एकरी ४ ते ५ टन चांगले कुजलेले शेणखत किंवा १ टन गांडूळ खत जमिनीत मिसळावे. पेरणीपूर्वी बियाण्यास रायझोबियम (कडधान्ये) किंवा अ‍ॅझोटोबॅक्टर (कापूस/तृणधान्ये) + पीएसबी (स्फुरद विरघळवणारे जीवाणू) बीजप्रक्रिया करावी.",
    dosageMr:
      "बीजप्रक्रियेसाठी २५ ग्रॅम प्रति किलो बियाणे किंवा द्रवरूप जीवाणू खत ५ मिली प्रति किलो; जमिनीतून एकरी १ लिटर पीएसबी व केएमबी शेणखतात मिसळून द्यावे.",
    precautionMr:
      "जीवाणू खते व रासायनिक बुरशीनाशके एकाच वेळी एकत्र मिसळू नयेत; आधी बुरशीनाशक लावून सुकल्यावरच सावलीत जीवाणू खतांची बीजप्रक्रिया करावी.",
    fertilizerGuideMr:
      "रासायनिक खतांसोबत २५% सेंद्रिय खत व जीवाणू खते वापरल्यास जमिनीचा सामू सुधारतो व स्फुरद उपलब्धता वाढते.",
  },
  {
    id: "kb-cotton-soybean-fertilizer",
    cropMr: "कापूस व सोयाबीन",
    cropEn: "Cotton & Soybean Nutrition",
    titleMr: "कापूस बोंड वाढीसाठी व सोयाबीन दाणे भरण्यासाठी संपूर्ण खत व्यवस्थापन",
    titleEn: "Cotton & Soybean Yield-Booster Fertilizer Advisory",
    category: "Nutrition",
    season: "Kharif",
    symptomsMr:
      "कापसाची लाल्या अवस्था येणे (पाने लालसर होणे), पात्या व बोंडे गळणे किंवा सोयाबीनच्या शेंगा पोकळ राहणे.",
    symptomsEn:
      "Cotton reddening (magnesium/nitrogen stress), square/boll shedding, and poorly filled soybean pods.",
    solutionMr:
      "कापसात पेरणीनंतर ३० व ६० दिवसांनी नत्र व पालाशची दुसरी व तिसरी मात्रा द्यावी. लाल्या टाळण्यासाठी मॅग्नेशियम सल्फेट व २% युरिया + डीएपी फवारणी करावी. सोयाबीनमध्ये गंधक (सल्फर) दिल्यास तेलाचे प्रमाण व दाण्यांचे वजन वाढते.",
    dosageMr:
      "सोयाबीन पेरणीस एकरी डीएपी ५० किलो + पोटॅश २० किलो + बेंटोनाईट सल्फर १० किलो; कापूस बोंड अवस्थेत मॅग्नेशियम सल्फेट १० ग्रॅम + १९:१९:१९ किंवा १३:००:४५ ५ ग्रॅम प्रति लिटर फवारणी.",
    precautionMr:
      "अतिरिक्त युरिया टाळल्यास कापसावर रसशोषक किडींचा (मावा, तुडतुडे) प्रादुर्भाव कमी राहतो; पावसाचा अंदाज पाहूनच खत द्यावे.",
    fertilizerGuideMr:
      "कापसासाठी नत्र, स्फुरद, पालाश (४०:२०:२० किलो/एकरी विभागून) तसेच सल्फर व मॅग्नेशियम सल्फेट अत्यावश्यक आहे.",
  },
];

export const FARMER_SCENARIOS: FarmerScenario[] = [
  {
    id: "scenario-cotton",
    labelMr: "कापसावरील बोंडअळी",
    labelEn: "Cotton Bollworm",
    crop: "Cotton · कापूस",
    queryMarathi:
      "माझ्या कापसाच्या पिकाची बोंडे पोखरलेली आहेत आणि आत गुलाबी अळी दिसत आहे. आता कोणती फवारणी करावी?",
    sampleImagePath: "/src/assets/images/crop_cotton_bollworm_1796275180443.jpg",
  },
  {
    id: "scenario-fertilizer-npk",
    labelMr: "पिकांसाठी खत वापर सल्ला",
    labelEn: "NPK & Fertilizer Usage",
    crop: "Fertilizers · खत व्यवस्थापन",
    queryMarathi:
      "माझ्या कापूस व सोयाबीन पिकाला युरिया, डीएपी, पोटॅश आणि १९:१९:१९ किंवा ०:५२:३४ खते कोणत्या टप्प्यात, किती प्रमाणात व कशी वापरावीत ते सविस्तर सांगा.",
  },
  {
    id: "scenario-onion",
    labelMr: "कांद्यावर जांभळा करपा",
    labelEn: "Onion Purple Blotch",
    crop: "Onion · कांदा",
    queryMarathi:
      "कांद्याच्या पातीवर जांभळट डाग पडले आहेत आणि शेंडे पिवळे होऊन वाळत आहेत. यावर काय उपाय करावा?",
    sampleImagePath: "/src/assets/images/crop_onion_blight_1796275180674.jpg",
  },
  {
    id: "scenario-tomato",
    labelMr: "टोमॅटो पाने वाकडी होणे",
    labelEn: "Tomato Leaf Curl",
    crop: "Tomato · टोमॅटो",
    queryMarathi:
      "टोमॅटोची नवीन पाने वरच्या बाजूला वाकडी होऊन गोळा झाली आहेत आणि झाडावर पांढरी माशी दिसतेय. काय करावे?",
    sampleImagePath: "/src/assets/images/crop_tomato_leafcurl_1796275180791.jpg",
  },
  {
    id: "scenario-soybean",
    labelMr: "सोयाबीन पिवळी पाने व खत",
    labelEn: "Soybean Mosaic & Nutrition",
    crop: "Soybean · सोयाबीन",
    queryMarathi:
      "सोयाबीनच्या पानांवर पिवळे हिरवे ठिपके पडत आहेत आणि शेंगा नीट धरत नाहीत, कोणते औषध फवारावे आणि कोणते खत वापरावे?",
    sampleImagePath: "/src/assets/images/crop_soybean_mosaic_1796275182420.jpg",
  },
];
