import re
import requests
from flask import Flask, jsonify, request
from flask_cors import CORS
import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics.pairwise import cosine_similarity
from sklearn.pipeline import make_pipeline, make_union

app = Flask(__name__)
CORS(app)


# ===== Training phrases (English, Tagalog and Taglish) =====
# Used as an offline fallback if Ollama is unavailable.
training_phrases = {

    # Greetings & help
    "greeting": [
        "hi", "hello", "hey", "hey bot", "hi there", "hello po", "hi po", "howdy", "yo",
        "good morning", "good afternoon", "good evening", "good day", "good morning po",
        "hello barangay assistant", "hi assistant",
        "kumusta", "kamusta", "musta", "kumusta ka", "kamusta po", "magandang umaga",
        "magandang umaga po", "magandang hapon", "magandang gabi", "magandang tanghali",
        "magandang araw", "magandang araw po", "mabuhay", "uy", "hoy bot",
    ],
    "help": [
        "what can you do", "help me", "help", "menu options", "what can I ask you",
        "how can you help me", "what do you know", "show me what you can do",
        "can you help me", "I need help", "I have a question", "what topics do you cover",
        "tulong", "tulungan mo ako", "pwede mo ba akong tulungan", "ano ang kaya mong gawin",
        "ano ang pwede kong itanong", "may tanong ako", "kailangan ko ng tulong",
        "ano ang maitutulong mo", "anong mga tanong ang masasagot mo", "saan ako magsisimula",
        "paano ka gamitin",
    ],

    # Booking & calendar
    "booking": [
        "how do I book a facility", "reserve basketball court or hall", "book equipment or service",
        "how to make a reservation", "reservation", "reserve", "how do I reserve a facility",
        "I want to rent a hall", "choose a date for booking", "how to book", "I want to book",
        "steps to book", "how does booking work", "can I reserve online", "how to rent the gym",
        "I want to reserve the hall for my event", "book the outdoor event place",
        "how do I reserve a date", "where do I book", "how do I request a facility",
        "make a booking", "new reservation", "process of booking",
        "paano mag-book", "paano magbook ng pasilidad", "paano magreserba",
        "gusto kong magreserba ng hall", "gusto kong mag-book", "paano umupa ng gym",
        "paano umarkila ng hall", "magpa-reserve ako ng venue", "paano ako makakapag-reserve",
        "paano mag-reserve ng petsa", "paano ang proseso ng pagbo-book", "saan ako magbo-book",
        "pwede ba akong magreserba online", "gusto kong magrenta ng hall", "magbook po ako",
        "reserbasyon", "magreserba", "mag-book", "paano gumawa ng reserbasyon",
        "paano mag-request ng pasilidad",
    ],

    # Facilities
    "facilities": [
        "outdoor event place", "multipurpose gym", "multi purpose hall",
        "what facilities can I rent", "event venue or covered court", "what facilities do you offer",
        "list of facilities", "which places can I reserve", "do you have a basketball court",
        "is the gym for rent", "can I use the hall for a party", "venue for a birthday",
        "venue for a wedding reception", "facility options", "covered court",
        "what venues are available",
        "anong mga pasilidad ang meron", "anong pasilidad ang pwede kong rentahan",
        "may basketball court ba kayo", "pwede bang gamitin ang gym",
        "pwede ba ang hall para sa kaarawan", "saan pwedeng magdaos ng handaan",
        "lugar para sa party", "mga venue", "anong mga lugar ang pwedeng i-reserve",
        "pasilidad", "ano ang mga pasilidad ng barangay", "may covered court ba",
        "pwede bang magrenta ng gym",
    ],

    # Equipment
    "equipment": [
        "tables chairs tents", "rent tables", "borrow chairs or tents", "can I borrow a table",
        "equipment units available", "how many chairs are there", "do you lend tents",
        "borrow monobloc chairs", "folding tables for rent", "equipment list",
        "what equipment can I borrow", "borrow equipment", "I need chairs for an event",
        "I need a tent", "lend me tables", "how many tables can I borrow",
        "humiram ng upuan", "pwede bang humiram ng mesa", "hihiram ako ng tolda",
        "may tent ba kayo", "ilan ang available na upuan", "ilang mesa ang pwedeng hiramin",
        "mga kagamitan", "anong kagamitan ang pwedeng hiramin", "gusto kong humiram ng monobloc chairs",
        "kailangan ko ng mga upuan para sa okasyon", "may mga mesa ba", "pahiram ng tent",
        "paano humiram ng kagamitan", "mesa upuan tolda", "pwede bang magrenta ng mesa at upuan",
    ],

    # Services / certificates
    "services": [
        "barangay clearance", "barangay indigency", "first time job seeker certificate",
        "1st time job seeker", "can I get clearance", "what services do you offer",
        "request certificate or document", "I need a certificate of indigency",
        "how do I get a barangay clearance", "request a barangay document",
        "what documents can I request", "certificate for first time job seekers",
        "I need clearance for work", "document request", "list of services",
        "how do I get barangay clearance", "how can I get a clearance", "how to apply for barangay clearance",
        "how do I get a certificate of indigency", "how to get a certificate", "apply for clearance",
        "kumuha ng barangay clearance", "kailangan ko ng clearance", "sertipiko ng indigency",
        "kailangan ko ng certificate of indigency", "paano kumuha ng barangay clearance",
        "anong mga serbisyo ang meron", "anong dokumento ang pwede kong hingin",
        "humingi ng sertipiko", "mga serbisyo ng barangay", "gusto kong humingi ng dokumento",
        "paano mag-request ng sertipiko", "clearance para sa trabaho",
    ],
    "jobseeker": [
        "who can apply for job seeker certificate", "who qualifies for 1st time job seeker",
        "what is the first time job seeker certificate", "is the job seeker certificate for first time applicants",
        "who is eligible for the job seeker certificate", "first time looking for a job",
        "sino ang pwedeng kumuha ng job seeker certificate", "ano ang first time job seeker certificate",
        "para saan ang job seeker certificate", "first time ko pa lang maghanap ng trabaho",
        "kwalipikado ba ako sa first time job seeker", "bago pa lang akong naghahanap ng trabaho",
    ],
    "documents": [
        "what are the requirements for barangay clearance", "requirements for indigency",
        "what do I need to bring", "how long does it take to get a certificate",
        "processing time", "how many days for clearance", "do I need a valid id for clearance",
        "what documents are needed", "what should I bring for the certificate",
        "ano ang requirements para sa clearance", "ano ang dapat kong dalhin",
        "gaano katagal makuha ang sertipiko", "ilang araw bago makuha ang clearance",
        "kailangan ba ng valid id", "anong mga dokumento ang kailangan",
        "ano ang mga kailangan para sa indigency",
    ],

    # Hours & availability
    "hours": [
        "when are you open", "what are your operating hours", "what time do you open",
        "what time do you close", "office hours", "are you open on weekends",
        "are you open on saturday", "until what time are you open", "barangay hall schedule",
        "anong oras kayo bukas", "anong oras magsasara", "kailan kayo bukas", "oras ng opisina",
        "bukas ba kayo tuwing sabado", "bukas ba kayo ngayon", "hanggang anong oras kayo",
        "iskedyul ng barangay hall", "anong oras ang opisina",
    ],
    "availability": [
        "is the hall available", "when is it available", "what dates are available",
        "check facility availability", "is the gym free on saturday", "is the outdoor event place free",
        "check if the date is open", "which dates are open", "do you have a slot on december 3",
        "can I check availability", "show available dates", "is it available next week", "is there a slot",
        "available ba ang hall", "available ba ang gym", "kailan available",
        "anong mga petsa ang available", "may bakante ba", "bakante ba sa sabado",
        "pwede ba sa susunod na linggo", "tingnan ang availability", "pakitingnan kung available",
        "may slot pa ba", "libre ba ang hall sa petsang iyan", "available pa ba ito",
    ],

    # Cancellation, rules & fees
    "cancellation": [
        "cancel my reservation", "how do I cancel a booking", "I want to cancel", "cancel my request",
        "change my reservation", "can I reschedule", "how to cancel a request", "undo my booking",
        "I cannot make it anymore", "cancel booking",
        "kanselahin ang reserbasyon", "paano kanselahin ang booking", "gusto kong i-cancel",
        "paano mag-cancel ng request", "hindi na ako makakapunta", "ibahin ang petsa ng booking",
        "pwede bang ilipat ang petsa", "i-cancel ko po ang reservation",
        "paano i-cancel ang hiniram na upuan", "pwede bang i-reschedule",
    ],
    "rules": [
        "booking rules or requirements", "requirements for booking", "what are the rules",
        "rules for renting the hall", "booking policy", "terms for borrowing equipment",
        "what do I need to book", "guidelines for reservation", "are there limits",
        "ano ang mga patakaran", "mga alituntunin sa pag-book", "requirements para mag-book",
        "ano ang kailangan para mag-reserve", "patakaran sa paghiram ng kagamitan",
        "ano ang rules sa pagrenta ng hall", "mga kondisyon sa reserbasyon", "may limitasyon ba",
    ],
    "fees": [
        "how much does it cost to rent a hall or gym", "what are your rates", "is it free",
        "how much is the rental fee", "do I have to pay", "price of renting chairs",
        "is borrowing equipment free", "is the clearance free", "how much is barangay clearance",
        "cost of indigency", "payment", "how do I pay", "how much for the gym", "how much is the hall",
        "how much to rent", "how much to borrow tables", "what is the price",
        "magkano ang renta ng hall", "magkano ang bayad", "libre ba", "may bayad ba",
        "magkano ang clearance", "magkano ang upa sa gym", "magkano ang pagrenta ng upuan",
        "libre ba ang paghiram ng mesa", "paano magbayad", "ilang piso ang bayad", "presyo ng renta",
    ],

    # Portal help
    "quantity": [
        "can I book multiple tables or chairs", "how many can I borrow", "how many units can I book",
        "can I change the quantity", "maximum number of chairs", "can I borrow more than one tent",
        "how do I set the quantity", "limit per request",
        "pwede ba akong humiram ng maraming mesa", "ilan ang pwede kong hiramin",
        "ilang unit ang pwede kong i-book", "paano baguhin ang dami", "pinakamataas na bilang ng upuan",
        "pwede bang higit sa isa ang tolda", "paano itakda ang dami", "hanggang ilan ang pwedeng hiramin",
    ],
    "unavailable": [
        "why does chairs or tents say not available", "why is it not available", "why can't I book",
        "why is the date red", "why is the button disabled", "what does not available mean",
        "the chairs are out of stock", "why are the tents unavailable", "there are no units left",
        "why can't I click book", "date is unavailable",
        "bakit hindi available ang mga upuan", "bakit hindi available ang tolda", "bakit pula ang petsa",
        "bakit hindi ko ma-click", "ano ang ibig sabihin ng not available", "wala na bang natitirang unit",
        "bakit walang available", "ubos na ba ang upuan", "bakit hindi ako makapag-book", "bakit walang tent",
    ],
    "history": [
        "where can I see my bookings", "check my request status", "my reservations", "booking history",
        "did my booking get approved", "status of my request", "is my request approved",
        "my pending requests", "where is my history",
        "nasaan ang mga booking ko", "tingnan ang status ng request ko", "na-approve na ba ang reservation ko",
        "kasaysayan ng booking", "ano na ang lagay ng request ko", "pending pa ba ang booking ko",
        "nasaan ang history ko", "status ng reserbasyon",
    ],
    "account": [
        "how do I register", "create an account", "how to sign up", "how do I make an account",
        "who can register", "register as a resident", "what do I need to register", "account creation",
        "how long until my account is approved", "why is my account pending", "forgot password",
        "I can't log in", "login problem", "reset password",
        "paano mag-register", "paano gumawa ng account", "paano mag-sign up", "magpaparehistro ako",
        "ano ang kailangan para makapag-register", "gaano katagal bago ma-approve ang account ko",
        "bakit pending pa ang account ko", "nakalimutan ko ang password", "hindi ako makapag-login",
        "hindi ako makapasok sa account", "paano mag-reset ng password",
    ],

    # Other
    "contact": [
        "where is the barangay hall", "what is the barangay hall address", "contact number of barangay",
        "how can I contact the barangay", "phone number", "email of the admin desk",
        "how to reach the admin", "talk to a person", "speak to barangay staff", "office location",
        "saan ang barangay hall", "ano ang address ng barangay hall", "numero ng barangay",
        "paano makontak ang barangay", "paano makausap ang admin", "nasaan ang opisina",
        "makausap ang kawani", "telepono ng barangay", "saan po ang barangay hall",
    ],
    "identity": [
        "who are you", "what are you", "are you a bot", "are you a real person", "what is your name",
        "who made you", "are you human",
        "are you a robot", "what is this chatbot", "are you an AI",
        "sino ka", "ano ka", "tao ka ba", "bot ka ba", "ano ang pangalan mo", "sino ang gumawa sa iyo",
        "sino po kayo", "sino kayo", "ano po kayo", "robot ka ba", "totoong tao ka ba",
    ],
    "offtopic": [
        "what is the weather today", "tell me a joke", "who won the game", "bitcoin price",
        "what is the capital of france", "solve this math problem", "write my essay", "play some music",
        "recommend a movie", "what is the news today", "translate this sentence", "who is the president",
        "ano ang panahon ngayon", "magkwento ka ng joke", "sino ang nanalo sa laro", "presyo ng bitcoin",
        "ano ang kabisera ng pransya", "gawan mo ako ng assignment", "magpatugtog ng musika",
        "magrekomenda ng pelikula", "ano ang balita ngayon", "sino ang presidente",
    ],
    "emergency": [
        "emergency", "I need help urgently", "call the police", "there is a fire", "someone is hurt",
        "need an ambulance", "report a crime", "tanod",
        "emergency po", "may sunog", "may nasaktan", "kailangan ko ng ambulansya", "tumawag ng pulis",
        "may krimen", "kailangan ng agarang tulong", "may emergency", "may aksidente",
    ],
    "thanks": [
        "thanks", "thank you", "thank you so much", "thanks a lot", "ok thanks", "much appreciated",
        "thanks for the help",
        "salamat", "maraming salamat", "salamat po", "salamat sa tulong", "salamat ha", "ayos salamat",
        "thank you po",
    ],
    "goodbye": [
        "bye", "goodbye", "see you", "see you later", "that's all", "I'm done", "ok bye",
        "paalam", "sige paalam", "hanggang sa muli", "sige po", "bye po", "iyon lang po", "tapos na ako",
    ],
}

# Flat list of (phrase, intent) used for training
training_data = [
    (phrase, intent)
    for intent, phrases in training_phrases.items()
    for phrase in phrases
]


# ===== Offline fallback replies (English and Tagalog) =====
responses = {
    "greeting": {
        "en": "Hello! I can help with facility rentals, equipment (tables, chairs, tents), barangay certificates/services, booking steps, and cancellations.",
        "tl": "Kumusta! Matutulungan kita sa pagrenta ng pasilidad, paghiram ng kagamitan (mesa, upuan, tolda), mga serbisyo at sertipiko ng barangay, mga hakbang sa pag-book, at pagkansela.",
    },
    "help": {
        "en": "Try asking about: booking a facility, Outdoor Event Place/Gym/Hall, Tables/Chairs/Tents, Barangay Clearance/Indigency/Job Seeker Certificate, hours, fees, or cancellations. You can ask in English or Tagalog.",
        "tl": "Subukan mong magtanong tungkol sa: pag-book ng pasilidad, Outdoor Event Place/Gym/Hall, Mesa/Upuan/Tolda, Barangay Clearance/Indigency/Job Seeker Certificate, oras ng bukas, bayad, o pagkansela. Pwede kang magtanong sa English o Tagalog.",
    },
    "booking": {
        "en": "Select a facility, equipment, or service on the page, choose an available date on the calendar, set the quantity if applicable, and review your booking.",
        "tl": "Pumili ng pasilidad, kagamitan, o serbisyo sa pahina, pumili ng available na petsa sa kalendaryo, itakda ang dami kung kailangan, at i-review ang iyong booking.",
    },
    "facilities": {
        "en": "Available facilities include the Outdoor Event Place, Multipurpose Gym, and Multi Purpose Hall. Check their status cards and calendar dates for availability.",
        "tl": "Ang mga pasilidad ay ang Outdoor Event Place, Multipurpose Gym, at Multi Purpose Hall. Tingnan ang kanilang status card at mga petsa sa kalendaryo para malaman ang availability.",
    },
    "equipment": {
        "en": "Equipment listings include Tables, Chairs, and Tents. Rentable unit counts are shown on each card and checked for your selected date.",
        "tl": "Kasama sa mga kagamitan ang Mesa (Tables), Upuan (Chairs), at Tolda (Tents). Makikita sa bawat card ang bilang ng magagamit na unit at sinusuri ito para sa petsang pinili mo.",
    },
    "services": {
        "en": "Services include the 1st Time Job Seeker Certificate, Barangay Clearance, and Barangay Indigency. You can check availability right from the Services section.",
        "tl": "Kasama sa mga serbisyo ang 1st Time Job Seeker Certificate, Barangay Clearance, at Barangay Indigency. Maaari mong tingnan ang availability sa Services section.",
    },
    "jobseeker": {
        "en": "First-time job seekers looking for employment documents can check the 1st Time Job Seeker Certificate option under Services.",
        "tl": "Ang mga first-time job seeker na naghahanap ng dokumento para sa trabaho ay maaaring tingnan ang 1st Time Job Seeker Certificate sa ilalim ng Services.",
    },
    "documents": {
        "en": "Requirements and processing time depend on the document and are set by the barangay office. Check the service under Services or ask the admin desk for the exact list.",
        "tl": "Ang mga requirement at tagal ng pagproseso ay depende sa dokumento at itinatakda ng barangay office. Tingnan ang serbisyo sa ilalim ng Services o magtanong sa admin desk para sa eksaktong listahan.",
    },
    "hours": {
        "en": "Barangay hall office hours are 8:00 AM to 5:00 PM. Facility and service slot availability depends on the selected date—check the Availability section or calendar, or ask the admin desk for weekend schedules.",
        "tl": "Ang oras ng opisina ng barangay hall ay 8:00 AM hanggang 5:00 PM. Ang availability ng mga pasilidad at serbisyo ay depende sa napiling petsa—tingnan ang Availability section o kalendaryo, o magtanong sa admin desk para sa iskedyul tuwing weekend.",
    },
    "availability": {
        "en": "Card statuses show current availability or unit counts, and clicking a resource lets you pick a date to check date-specific availability.",
        "tl": "Ipinapakita ng status ng mga card ang kasalukuyang availability o bilang ng unit. I-click ang isang resource at pumili ng petsa para makita ang availability sa petsang iyon.",
    },
    "cancellation": {
        "en": "To cancel a reservation, open Settings > History and press Cancel on an active request. To change a date, please reach out to the barangay admin desk.",
        "tl": "Para kanselahin ang reserbasyon, buksan ang Settings > History at pindutin ang Cancel sa active request. Para palitan ang petsa, makipag-ugnayan sa admin desk ng barangay.",
    },
    "rules": {
        "en": "Availability depends on the selected date and rentable unit limits. Make sure your details are accurate before finishing your booking review.",
        "tl": "Nakadepende ang availability sa napiling petsa at sa limitasyon ng rentable na unit. Siguraduhing tama ang iyong detalye bago tapusin ang pag-review ng booking.",
    },
    "fees": {
        "en": "Rental rules, fees, and approval requirements are handled by the barangay office. Please check with the admin desk for exact rates.",
        "tl": "Ang mga patakaran sa renta, bayad, at approval ay hawak ng barangay office. Magtanong sa admin desk para sa eksaktong halaga.",
    },
    "quantity": {
        "en": "Yes. When equipment is available for your chosen date, you can adjust the quantity before reviewing your booking. The limit is shown under the quantity buttons.",
        "tl": "Oo. Kapag available ang kagamitan sa napili mong petsa, maaari mong baguhin ang dami bago i-review ang booking. Makikita ang limitasyon sa ilalim ng mga quantity button.",
    },
    "unavailable": {
        "en": "When available units show 0 or a date is marked unavailable, no rentable units are open for that selection. Try another date or check again later.",
        "tl": "Kapag 0 ang available na unit o minarkahang unavailable ang petsa, wala nang magagamit na unit para sa pinili mo. Subukan ang ibang petsa o tingnan muli mamaya.",
    },
    "history": {
        "en": "Your requests and their status (Pending, Completed, or Cancelled) are listed under Settings > History. A request stays Pending until the barangay admin reviews it.",
        "tl": "Makikita ang iyong mga request at status nito (Pending, Completed, o Cancelled) sa Settings > History. Mananatiling Pending ang request hanggang ma-review ito ng barangay admin.",
    },
    "account": {
        "en": "To use the portal, register for a resident account. The barangay admin checks your details, valid ID, and live selfie before granting access, so new accounts stay pending until then. If you can't log in or forgot your password, double-check your email or ask the admin desk.",
        "tl": "Para magamit ang portal, mag-register ng resident account. Sinusuri ng barangay admin ang iyong detalye, valid ID, at live selfie bago bigyan ng access, kaya mananatiling pending ang bagong account hanggang doon. Kung hindi ka makapag-login o nakalimutan mo ang password, i-check ang iyong email o magtanong sa admin desk.",
    },
    "contact": {
        "en": "Barangay hall office hours are 8:00 AM to 5:00 PM. For the barangay hall's address and contact number, please ask the barangay admin desk directly.",
        "tl": "Ang oras ng opisina ng barangay hall ay 8:00 AM hanggang 5:00 PM. Para sa address at numero ng barangay hall, direktang magtanong sa admin desk ng barangay.",
    },
    "identity": {
        "en": "I'm the Barangay Assistant, an automated helper for the Barangay Portal. I can answer questions about facilities, equipment, services, booking, and cancellations.",
        "tl": "Ako ang Barangay Assistant, isang awtomatikong katulong ng Barangay Portal. Masasagot ko ang mga tanong tungkol sa pasilidad, kagamitan, serbisyo, pag-book, at pagkansela.",
    },
    "offtopic": {
        "en": "I can only help with the Barangay Portal: facilities, equipment, services, booking, fees, and cancellations. Try asking about one of those.",
        "tl": "Para lang sa Barangay Portal ang kaya kong tulungan: pasilidad, kagamitan, serbisyo, pag-book, bayad, at pagkansela. Subukang magtanong tungkol sa isa sa mga iyon.",
    },
    "emergency": {
        "en": "If this is an emergency, call 911 right away. For barangay assistance, contact the barangay hall directly. I can't send help from here.",
        "tl": "Kung emergency ito, tumawag agad sa 911. Para sa tulong ng barangay, direktang makipag-ugnayan sa barangay hall. Hindi ako makapagpapadala ng tulong mula rito.",
    },
    "thanks": {
        "en": "You're welcome! Let me know if you have other questions.",
        "tl": "Walang anuman! Magtanong lang kung may iba ka pang kailangan.",
    },
    "goodbye": {
        "en": "Goodbye! Come back anytime you need help with the Barangay Portal.",
        "tl": "Paalam! Bumalik ka lang kapag kailangan mo ng tulong sa Barangay Portal.",
    },
}

fallback_reply = {
    "en": "I didn't quite catch that. Ask me about facilities (Gym, Hall, Outdoor Event Place), equipment (Tables, Chairs, Tents), services (Clearance, Indigency, Job Seeker Certificate), booking steps, fees, or cancellations.",
    "tl": "Hindi ko masyadong naintindihan iyon. Magtanong tungkol sa pasilidad (Gym, Hall, Outdoor Event Place), kagamitan (Mesa, Upuan, Tolda), serbisyo (Clearance, Indigency, Job Seeker Certificate), pag-book, bayad, o pagkansela.",
}

empty_reply = {
    "en": "Please type a question first.",
    "tl": "Mag-type muna ng tanong.",
}


# Direct Q&A fallback bank using cosine similarity for varied phrasing
faq_pairs = [
    ("how much does it cost to rent a hall or gym", "fees"),
    ("what are your rates", "fees"),
    ("magkano ang renta ng hall o gym", "fees"),
    ("magkano ang bayad", "fees"),
    ("who can apply for job seeker certificate", "jobseeker"),
    ("sino ang pwedeng kumuha ng job seeker certificate", "jobseeker"),
    ("can I book multiple tables or chairs", "quantity"),
    ("pwede ba akong humiram ng maraming mesa o upuan", "quantity"),
    ("why does chairs or tents say not available", "unavailable"),
    ("bakit hindi available ang upuan o tolda", "unavailable"),
    ("how do I cancel a booking", "cancellation"),
    ("paano kanselahin ang booking", "cancellation"),
    ("where can I see my bookings", "history"),
    ("nasaan ang mga booking ko", "history"),
    ("how do I create an account", "account"),
    ("paano gumawa ng account", "account"),
]


# ===== Language detection =====
# Common Tagalog words. If the message has any of them, the reply is in Tagalog.
tagalog_words = {
    "ang", "ng", "mga", "sa", "ko", "mo", "ka", "ako", "ba", "po", "opo", "naman", "kayo", "kami",
    "natin", "paano", "magkano", "ano", "anong", "kailan", "saan", "bakit", "sino", "pwede", "puwede",
    "gusto", "kailangan", "hindi", "wala", "salamat", "kumusta", "kamusta", "musta", "magandang",
    "umaga", "hapon", "gabi", "tanghali", "humiram", "hihiram", "hiramin", "pahiram", "kanselahin",
    "magreserba", "reserbasyon", "upuan", "mesa", "tolda", "pasilidad", "libre", "bayad", "dokumento",
    "sertipiko", "paalam", "oras", "bukas", "bakante", "petsa", "dami", "mag", "ilan", "ilang",
    "hanggang", "kaya", "namin", "iyon", "iyan", "ito", "tulong", "tulungan", "nasaan", "nakalimutan",
    "kumuha", "serbisyo", "kagamitan", "patakaran", "alituntunin", "renta", "upa", "umupa", "mabuhay",
}


def detect_language(user_message: str) -> str:
    words = set(re.findall(r"[a-z]+", user_message.lower()))
    if words.intersection(tagalog_words):
        return "tl"
    return "en"


# ===== Fallback Models =====
texts = [item[0] for item in training_data]
labels = [item[1] for item in training_data]

clf_pipeline = make_pipeline(
    make_union(
        TfidfVectorizer(lowercase=True, ngram_range=(1, 2)),
        TfidfVectorizer(lowercase=True, analyzer="char_wb", ngram_range=(2, 5)),
    ),
    LogisticRegression(max_iter=2000, C=20),
)
clf_pipeline.fit(texts, labels)

faq_stop_words = [
    "how", "do", "does", "can", "could", "the", "is", "are", "what", "why", "where", "who", "to", "of", "my",
    "you", "your", "we", "it", "for", "on", "in", "or", "and", "any",
    "ang", "ng", "mga", "sa", "ba", "po", "ko", "mo", "ako", "ka", "ay", "na", "pa", "naman", "ito", "iyon",
    "ano", "anong", "paano", "saan", "pwede", "puwede", "bakit", "sino", "ilan", "o",
]

faq_vectorizer = TfidfVectorizer(lowercase=True, ngram_range=(1, 2), stop_words=faq_stop_words)
faq_matrix = faq_vectorizer.fit_transform([q for q, _ in faq_pairs])

INTENT_CONFIDENCE_THRESHOLD = 0.30
FAQ_SIMILARITY_THRESHOLD = 0.55

rules_terms = {"requirement", "requirements", "rule", "rules", "patakaran", "alituntunin", "kondisyon"}
booking_terms = {"book", "booking", "reservation", "reserve", "rent", "reserbasyon", "magreserba", "renta", "upa", "humiram"}


# ===== Local LLM (Ollama) =====
# Primary responder. Ollama must be running on this computer (ollama pull llama3.2).
OLLAMA_URL = "http://localhost:11434/api/chat"
OLLAMA_MODEL = "llama3.2"
OLLAMA_TIMEOUT = 60

SYSTEM_PROMPT = """You are the Barangay Assistant for the Barangay Portal.
Keep answers short (2 to 4 sentences). Only state facts from the list below.

Facts:
- Barangay hall office hours: 8:00 AM to 5:00 PM.
- Facilities: Outdoor Event Place, Multipurpose Gym, Multi Purpose Hall.
- Equipment offered: ONLY Tables, Chairs, and Tents (no videoke, sound systems, or other equipment). Rentable unit counts are shown on each card; 0 units or a marked unavailable date means none are open for that selection.
- Services: 1st Time Job Seeker Certificate (for first-time job seekers), Barangay Clearance, Barangay Indigency.
- To book: select a facility, equipment, or service on the page, choose an available date on the calendar, adjust quantity if applicable (limits are shown under the quantity buttons), then review your booking.
- History and cancellation: view your request status (Pending, Completed, or Cancelled) and cancel active requests under Settings > History. To change a booking date, contact the barangay admin desk.
- Requests stay Pending until the barangay admin reviews them.
- Account registration: new resident accounts stay Pending until the barangay admin verifies your details, valid ID, and live selfie. If you can't log in or forgot your password, double-check your email or ask the admin desk.

Rules:
- NEVER invent fees, addresses, phone numbers, weekend schedules, document requirements, processing times, curfews, or facility rules (such as whether personal items like videoke or speakers are allowed).
- If a user asks about an unlisted item (like videoke or speakers), permission, curfew, fee, address, phone number, or rule not stated in Facts, clearly state that it is not offered or that you do not have that information, and tell them to ask the barangay admin desk.
- If the question is not about the Barangay Portal, politely say you can only help with the portal.
- For emergencies, tell the user to call 911 right away and contact the barangay hall directly."""

language_hint = {
    "en": "Reply in English.",
    "tl": "Reply in natural, clear Tagalog.",
}


def ask_local_llm(user_message: str, lang: str):
    try:
        response = requests.post(
            OLLAMA_URL,
            json={
                "model": OLLAMA_MODEL,
                "messages": [
                    {"role": "system", "content": SYSTEM_PROMPT + "\n" + language_hint[lang]},
                    {"role": "user", "content": user_message},
                ],
                "stream": False,
                "options": {"temperature": 0.2},
            },
            timeout=OLLAMA_TIMEOUT,
        )
        response.raise_for_status()
        reply = response.json()["message"]["content"].strip()
        return reply or None
    except (requests.RequestException, KeyError, ValueError):
        return None  # Ollama is not running or sent an unexpected answer


def get_bot_reply(user_message: str) -> str:
    lang = detect_language(user_message)

    # LLM-first: let Ollama handle the query with SYSTEM_PROMPT
    llm_reply = ask_local_llm(user_message, lang)
    if llm_reply:
        return llm_reply

    # Offline fallback (if Ollama is not running)
    words = set(re.findall(r"[a-z]+", user_message.lower()))
    mentions_rules = words.intersection(rules_terms)
    mentions_booking = words.intersection(booking_terms)
    if mentions_rules and mentions_booking:
        return responses["rules"][lang]

    query_vec = faq_vectorizer.transform([user_message])
    sims = cosine_similarity(query_vec, faq_matrix)[0]
    best_faq_idx = int(np.argmax(sims))
    if sims[best_faq_idx] >= FAQ_SIMILARITY_THRESHOLD:
        return responses[faq_pairs[best_faq_idx][1]][lang]

    probs = clf_pipeline.predict_proba([user_message])[0]
    best_idx = int(np.argmax(probs))
    if probs[best_idx] >= INTENT_CONFIDENCE_THRESHOLD:
        return responses[clf_pipeline.classes_[best_idx]][lang]

    return fallback_reply[lang]


@app.route("/chat", methods=["POST"])
def chat():
    data = request.get_json(silent=True) or {}
    message = (data.get("message") or "").strip()
    if not message:
        return jsonify({"reply": empty_reply["en"]}), 400
    return jsonify({"reply": get_bot_reply(message)})


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=True)