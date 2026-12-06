import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bike,
  BookOpen,
  Bus,
  Car,
  Compass,
  ExternalLink,
  Flame,
  History,
  Landmark,
  LocateFixed,
  MapPin,
  Navigation,
  Plane,
  Search,
  Sparkles,
  TrainFront,
  UserCheck,
  Volume2,
  
  Square,X,
} from 'lucide-react';
import { Badge, Button, Card, Input, Spinner } from '@/components/ui';
import { useGeolocation } from '@/hooks';
import { api } from '@/lib/api';
import { formatDistance, haversineKm } from '@/lib/geo';
import type { GeoPlace } from '@/lib/schemas';
import { useMap } from '@/stores/map';
import { useI18nStore } from '@/stores/i18n';

interface TempleItem {
  id: string;
  name: string;
  city: string;
  state: string;
  deity: string;
  deityGroup: 'Vishnu' | 'Shiva' | 'Devi' | 'All';
  era: 'Ancient' | 'Modern';
  category: 'Jyotirlinga' | 'Divya Desam' | 'Shakti Peetha' | 'Char Dham' | 'Iconic Heritage';
  lat: number;
  lon: number;
  image: string;
  bestTime: string;
  highlights: string;
  fullStory: string;
  saintName: string;
  saintStory: string;
  hasDirectAirport: boolean;
  airportName: string;
  airportCode: string;
  airportCity: string;
  airportDistanceKm: number;
}

interface DeityGuide {
  id: string;
  name: string;
  title: string;
  mantra: string;
  meaning: string;
  symbols: string;
  famousShrines: { name: string; city: string; lat: number; lon: number }[];
  filterKey: string;
}

const SHORT_DISTANCE_KM = 120;

const DEITY_GUIDES: DeityGuide[] = [
  {
    id: 'vishnu',
    name: 'Lord Vishnu, Sri Rama & Krishna',
    title: 'Preserver of Dharma · Dashavatara',
    mantra: 'Om Namo Bhagavate Vasudevaya',
    meaning: 'I bow to Lord Vasudeva, the indwelling Supreme Being who sustains righteousness and cosmic order.',
    symbols: 'Shankha (Conch), Sudarshana Chakra, Kodanda Bow (Rama), Flute (Krishna)',
    famousShrines: [
      { name: 'Tirumala Venkateswara', city: 'Tirupati, AP', lat: 13.6833, lon: 79.3472 },
      { name: 'Ram Janmabhoomi Mandir', city: 'Ayodhya, UP', lat: 26.7956, lon: 82.1944 },
      { name: 'Padmanabhaswamy Temple', city: 'Thiruvananthapuram, KL', lat: 8.4829, lon: 76.9436 },
      { name: 'Jagannath Temple', city: 'Puri, Odisha', lat: 19.8049, lon: 85.8179 },
    ],
    filterKey: 'Vishnu',
  },
  {
    id: 'shiva',
    name: 'Lord Shiva (Mahadeva)',
    title: 'Adi Yogi · Transformer & Supreme Ascetic',
    mantra: 'Om Namah Shivaya',
    meaning: 'Salutations to the auspicious One who dissolves illusion and grants inner stillness and liberation.',
    symbols: 'Trishula, Damaru, Crescent Moon, Sacred Ganga, Nandi',
    famousShrines: [
      { name: 'Kashi Vishwanath', city: 'Varanasi, UP', lat: 25.3109, lon: 83.0107 },
      { name: 'Shri Kedarnath', city: 'Uttarakhand', lat: 30.7352, lon: 79.0669 },
      { name: 'Srisailam Mallikarjuna', city: 'Andhra Pradesh', lat: 16.0736, lon: 78.8685 },
      { name: 'Arunachaleswarar', city: 'Tiruvannamalai, TN', lat: 12.2319, lon: 79.0677 },
    ],
    filterKey: 'Shiva',
  },
  {
    id: 'devi',
    name: 'Adi Shakti (Durga, Meenakshi, Lakshmi, Saraswati)',
    title: 'Divine Mother · Power, Wisdom & Grace',
    mantra: 'Sarva Mangala Mangalye Shive Sarvartha Sadhike',
    meaning: 'O auspicious Mother, bestower of all blessings, refuge of the universe, we bow to You.',
    symbols: 'Lotus, Conch, Trident, Veena (Saraswati), Abhaya Mudra',
    famousShrines: [
      { name: 'Meenakshi Amman', city: 'Madurai, TN', lat: 9.9195, lon: 78.1193 },
      { name: 'Kamakhya Temple', city: 'Guwahati, Assam', lat: 26.1664, lon: 91.7055 },
      { name: 'Kanaka Durga Temple', city: 'Vijayawada, AP', lat: 16.5153, lon: 80.6061 },
      { name: 'Mata Vaishno Devi', city: 'Katra, J&K', lat: 33.0308, lon: 74.949 },
    ],
    filterKey: 'Devi',
  },
  {
    id: 'ganesha',
    name: 'Lord Ganesha (Vighnaharta)',
    title: 'Remover of Obstacles · Lord of Wisdom & Beginnings',
    mantra: 'Om Gam Ganapataye Namah',
    meaning: 'Salutations to Lord Ganesha, invoked before every auspicious journey, prayer, and endeavor.',
    symbols: 'Modak, Ankusha, Lotus, Mushika (Mouse)',
    famousShrines: [
      { name: 'Siddhivinayak Temple', city: 'Mumbai, MH', lat: 19.0168, lon: 72.8302 },
      { name: 'Kanipakam Vinayaka', city: 'Chittoor, AP', lat: 13.2775, lon: 79.0324 },
      { name: 'Dagdusheth Halwai', city: 'Pune, MH', lat: 18.5164, lon: 73.8561 },
    ],
    filterKey: 'Ganesha',
  },
  {
    id: 'hanuman',
    name: 'Lord Hanuman (Anjaneya)',
    title: 'Embodiment of Bhakti, Strength & Selfless Service',
    mantra: 'Om Hanumate Namah',
    meaning: 'Salutations to Hanuman, son of Vayu, whose devotion to Sri Rama grants fearlessness and strength.',
    symbols: 'Gada (Mace), Sanjeevani Mountain, Sindoor',
    famousShrines: [
      { name: 'Hanuman Garhi', city: 'Ayodhya, UP', lat: 26.7945, lon: 82.2016 },
      { name: 'Sankat Mochan', city: 'Varanasi, UP', lat: 25.282, lon: 82.9999 },
      { name: 'Kondagattu Anjaneya', city: 'Jagtial, Telangana', lat: 18.672, lon: 78.8944 },
    ],
    filterKey: 'Hanuman',
  },
  {
    id: 'murugan',
    name: 'Lord Murugan (Subrahmanya / Kartikeya)',
    title: 'Lord of Valor, Youth & Spiritual Wisdom',
    mantra: 'Om Saravanabhava',
    meaning: 'Sacred six-syllable mantra invoking the six-faced Lord who destroys negativity and ignorance.',
    symbols: 'Vel (Sacred Spear), Peacock, Rooster Banner',
    famousShrines: [
      { name: 'Palani Murugan Temple', city: 'Palani, TN', lat: 10.4393, lon: 77.5214 },
      { name: 'Tiruchendur Murugan', city: 'Thoothukudi, TN', lat: 8.4961, lon: 78.1293 },
      { name: 'Kukke Subramanya', city: 'Dakshina Kannada, KA', lat: 12.6626, lon: 75.6164 },
    ],
    filterKey: 'Murugan',
  },
];

const JYOTIRLINGAS = [
  { name: 'Somnath', place: 'Veraval, Gujarat', lat: 20.888, lon: 70.4012 },
  { name: 'Mallikarjuna', place: 'Srisailam, Andhra Pradesh', lat: 16.0736, lon: 78.8685 },
  { name: 'Mahakaleshwar', place: 'Ujjain, Madhya Pradesh', lat: 23.1828, lon: 75.7682 },
  { name: 'Omkareshwar', place: 'Khandwa, Madhya Pradesh', lat: 22.2455, lon: 76.151 },
  { name: 'Kedarnath', place: 'Rudraprayag, Uttarakhand', lat: 30.7352, lon: 79.0669 },
  { name: 'Bhimashankar', place: 'Pune, Maharashtra', lat: 19.0721, lon: 73.5358 },
  { name: 'Kashi Vishwanath', place: 'Varanasi, Uttar Pradesh', lat: 25.3109, lon: 83.0107 },
  { name: 'Trimbakeshwar', place: 'Nashik, Maharashtra', lat: 19.9322, lon: 73.5307 },
  { name: 'Vaidyanath', place: 'Deoghar, Jharkhand', lat: 24.4925, lon: 86.7 },
  { name: 'Nageshwar', place: 'Dwarka, Gujarat', lat: 22.3358, lon: 69.0869 },
  { name: 'Ramanathaswamy', place: 'Rameswaram, Tamil Nadu', lat: 9.2881, lon: 79.3174 },
  { name: 'Grishneshwar', place: 'Aurangabad, Maharashtra', lat: 20.025, lon: 75.1699 },
];

const FAMOUS_TEMPLES: TempleItem[] = [
  {
    id: 'arunachalam',
    name: 'Arunachaleswarar Temple (Annamalaiyar)',
    city: 'Tiruvannamalai',
    state: 'Tamil Nadu',
    deity: 'Lord Shiva (Agni Lingam)',
    deityGroup: 'Shiva',
    era: 'Ancient',
    category: 'Iconic Heritage',
    lat: 12.2319,
    lon: 79.0677,
    image: 'https://www.tamilnadutourism.com/uploads/attractions/banners/bd546c5c-204a-4b5a-8287-9da6b45b5679.webp',
    bestTime: 'Nov – Feb · Girivalam on Full Moon',
    highlights: 'Pancha Bhoota Stalam representing Fire at the foot of Arunachala Hill.',
    fullStory:
      'Spanning 25 acres at the base of the sacred Arunachala Hill, Arunachaleswarar Temple represents the Agni (Fire) element among the five Pancha Bhoota Stalams. Built over centuries by the Chola, Hoysala, and Vijayanagara dynasties, it features nine towering gopurams and is the center of the 14-km barefoot Girivalam circumambulation.',
    saintName: 'Bhagavan Sri Ramana Maharshi (1879–1950)',
    saintStory:
      'Born as Venkataraman in Madurai, Sri Ramana Maharshi experienced spontaneous Self-realization at age 16 and felt irresistibly drawn to Arunachala in 1896. He spent years in deep unbroken silence inside the underground Patala Lingam vault of this very temple, then in Virupaksha Cave and Skandashram on the sacred hill, before establishing Sri Ramanasramam at its foot—teaching the timeless path of Self-Enquiry ("Who am I?"). Saints Yogi Ramsuratkumar and Seshadri Swamigal also lived here.',
    hasDirectAirport: false,
    airportName: 'Chennai Intl Airport',
    airportCode: 'MAA',
    airportCity: 'Chennai',
    airportDistanceKm: 165,
  },
  {
    id: 'tirumala',
    name: 'Sri Venkateswara Temple (Tirumala)',
    city: 'Tirupati',
    state: 'Andhra Pradesh',
    deity: 'Lord Venkateswara (Balaji)',
    deityGroup: 'Vishnu',
    era: 'Ancient',
    category: 'Divya Desam',
    lat: 13.6833,
    lon: 79.3472,
    image: 'https://upload.wikimedia.org/wikipedia/commons/4/4e/Tirumala_090615.jpg?utm_source=en.wikipedia.org&utm_campaign=index&utm_content=original',
    bestTime: 'Sep – Mar · 24/7 Sarva & Special Darshan',
    highlights: 'World’s most visited Hindu hill shrine atop the Seven Hills of Seshachalam.',
    fullStory:
      'Revered as Kaliyuga Vaikuntha and one of the 108 Divya Desams, the Tirumala shrine houses a Swayambhu (self-manifested) Vigraha of Lord Venkateswara. Patronized by Pallavas, Cholas, and Sri Krishnadevaraya of Vijayanagara, its Ananda Nilayam vimana is gilded in pure gold.',
    saintName: 'Tallapaka Annamacharya & Sri Ramanujacharya',
    saintStory:
      '15th-century saint-composer Tallapaka Annamacharya composed over 32,000 devotional sankirtanas in praise of Lord Venkateswara right on these hills. Earlier, in the 11th century, Sri Ramanujacharya institutionalized the temple’s daily Agama worship and climbed Tirumala on his knees out of reverence for the sacred hill.',
    hasDirectAirport: true,
    airportName: 'Tirupati International Airport',
    airportCode: 'TIR',
    airportCity: 'Tirupati',
    airportDistanceKm: 39,
  },
  {
    id: 'rammandir',
    name: 'Shri Ram Janmabhoomi Mandir',
    city: 'Ayodhya',
    state: 'Uttar Pradesh',
    deity: 'Balak Ram (Sri Rama)',
    deityGroup: 'Vishnu',
    era: 'Modern',
    category: 'Iconic Heritage',
    lat: 26.7956,
    lon: 82.1944,
    image: 'https://upload.wikimedia.org/wikipedia/commons/d/de/Shri_Ram_Janambhoomi_Mandir%2C_Ayodhya_Dham.jpg?utm_source=en.wikipedia.org&utm_campaign=index&utm_content=original',
    bestTime: 'Oct – Mar · Ram Navami & Deepotsav',
    highlights: 'Monumental 2024 Nagara-style pink sandstone temple at the birthplace of Lord Rama.',
    fullStory:
      'Consecrated on January 22, 2024, this grand three-storey Nagara-style temple was built entirely from Bansi Paharpur pink sandstone and Makrana marble without a single gram of iron or steel, designed to endure for over 1,000 years with an astronomical Surya Tilak mirror mechanism on Ram Navami.',
    saintName: 'Maharshi Valmiki & Goswami Tulsidas',
    saintStory:
      'Ayodhya is eternalized in Sage Valmiki’s Sanskrit Ramayana and later in 16th-century poet-saint Goswami Tulsidas’s Ramcharitmanas, begun in Ayodhya on Ram Navami in 1574 CE, bringing the ideals of Maryada Purushottam Sri Rama to every household across India.',
    hasDirectAirport: true,
    airportName: 'Maharishi Valmiki Intl Airport',
    airportCode: 'AYJ',
    airportCity: 'Ayodhya',
    airportDistanceKm: 10,
  },
  {
    id: 'akshardham',
    name: 'Swaminarayan Akshardham Temple',
    city: 'New Delhi',
    state: 'Delhi',
    deity: 'Bhagwan Swaminarayan',
    deityGroup: 'Vishnu',
    era: 'Modern',
    category: 'Iconic Heritage',
    lat: 28.6127,
    lon: 77.2773,
    image: 'https://akshardham.com/newdelhi/wp-content/uploads/2015/06/akshardham_facts_and_figure_banner.jpg',
    bestTime: 'Oct – Mar · Evening Sahaj Anand Water Show',
    highlights: '2005 architectural wonder carved from Rajasthani pink sandstone and Italian marble.',
    fullStory:
      'Opened in 2005 along the banks of the Yamuna, Akshardham showcases 10,000 years of Indian culture, spirituality, and architecture with 234 hand-carved pillars, 9 ornate domes, 20,000 murtis of sages and devotees, and zero structural steel.',
    saintName: 'Pramukh Swami Maharaj (1921–2016)',
    saintStory:
      'Inspired by Yogiji Maharaj and brought to reality in just five years by BAPS spiritual leader Pramukh Swami Maharaj with over 3,000 volunteers and 7,000 artisans, honoring Bhagwan Swaminarayan’s message of pure devotion and moral living.',
    hasDirectAirport: true,
    airportName: 'Indira Gandhi International Airport',
    airportCode: 'DEL',
    airportCity: 'New Delhi',
    airportDistanceKm: 23,
  },
  {
    id: 'padmanabhaswamy',
    name: 'Sree Padmanabhaswamy Temple',
    city: 'Thiruvananthapuram',
    state: 'Kerala',
    deity: 'Lord Anantha Padmanabha (Vishnu)',
    deityGroup: 'Vishnu',
    era: 'Ancient',
    category: 'Divya Desam',
    lat: 8.4829,
    lon: 76.9436,
    image: 'https://www.sreestours.com/wp-content/uploads/2025/08/sree-padmanabhaswamy-temple-thiruvananthapuram-4.jpg',
    bestTime: 'Oct – Feb · Strict Traditional Dress Code',
    highlights: 'Ancient Dravidian-Kerala shrine where Lord Vishnu reclines on Adi Sesha.',
    fullStory:
      'Celebrated in the Sangam literature and the hymns of the Alvars, the temple houses an extraordinary 18-foot idol of Maha Vishnu reclining on the five-hooded serpent Anantha, viewed through three separate sanctum doors.',
    saintName: 'Vilwamangalam Swamiyar & Nammalvar',
    saintStory:
      'Kerala mystic saint Vilwamangalam Swamiyar had the divine vision of Lord Krishna/Vishnu emerging as a colossal reclining form in the Ananthankadu forest here, marking the sacred origin of the shrine; 9th-century saint Nammalvar sang ecstatic Tamil hymns here.',
    hasDirectAirport: true,
    airportName: 'Trivandrum International Airport',
    airportCode: 'TRV',
    airportCity: 'Thiruvananthapuram',
    airportDistanceKm: 5,
  },
  {
    id: 'kamakhya',
    name: 'Kamakhya Shakti Peetha Temple',
    city: 'Guwahati',
    state: 'Assam',
    deity: 'Maa Kamakhya (Adi Shakti)',
    deityGroup: 'Devi',
    era: 'Ancient',
    category: 'Shakti Peetha',
    lat: 26.1664,
    lon: 91.7055,
    image: 'https://upload.wikimedia.org/wikipedia/commons/4/48/Kamakhya_Temple_-_DEV_8829.jpg?utm_source=en.wikipedia.org&utm_campaign=index&utm_content=original',
    bestTime: 'Oct – Apr · Ambubachi Mela (Jun)',
    highlights: 'Premier Maha Shakti Peetha atop Nilachal Hill overlooking the Brahmaputra.',
    fullStory:
      'One of the oldest and most revered of the 51 Shakti Peethas, where the sanctum has no idol but a sacred natural rock fissure fed by an eternal underground spring—honoring the Divine Mother’s creative power.',
    saintName: 'Sage Vasishtha & Matsyendranath',
    saintStory:
      'Ancient Siddha masters including Matsyendranath, Gorakhnath, and Sage Vasishtha practiced deep Shakta sadhana on Nilachal Hill, making Kamakhya one of India’s foremost centers of Devi Tantra and spiritual awakening.',
    hasDirectAirport: true,
    airportName: 'Lokpriya Gopinath Bordoloi Intl Airport',
    airportCode: 'GAU',
    airportCity: 'Guwahati',
    airportDistanceKm: 20,
  },
  {
    id: 'meenakshi',
    name: 'Meenakshi Amman Temple',
    city: 'Madurai',
    state: 'Tamil Nadu',
    deity: 'Goddess Meenakshi & Sundareswarar',
    deityGroup: 'Devi',
    era: 'Ancient',
    category: 'Shakti Peetha',
    lat: 9.9195,
    lon: 78.1193,
    image: 'https://i.natgeofe.com/n/b9e9b8d1-fa08-4b90-96bb-310cace03847/meenakshi-amman-temple-india.jpg',
    bestTime: 'Oct – Mar · 5:00 AM – 12:30 PM, 4:00 PM – 9:30 PM',
    highlights: 'Towering sculpted Dravidian gopurams and the Hall of Thousand Pillars.',
    fullStory:
      'At the heart of the 2,500-year-old city of Madurai stands this monumental Pandya-Nayak complex with 14 towering gopurams covered in thousands of colorful stucco deities, the Golden Lotus Tank (Porthamarai Kulam), and musical stone pillars.',
    saintName: 'Sambandar, Appar & Kumaraguruparar',
    saintStory:
      '7th-century Shaiva saint Thirugnana Sambandar sang Tamil Thevaram hymns here, and 17th-century poet-saint Kumaraguruparar composed the famous Meenakshi Ammai Pillaitamil right before the Goddess’s sanctum.',
    hasDirectAirport: true,
    airportName: 'Madurai Airport',
    airportCode: 'IXM',
    airportCity: 'Madurai',
    airportDistanceKm: 12,
  },
  {
    id: 'kedarnath',
    name: 'Shri Kedarnath Temple',
    city: 'Kedarnath',
    state: 'Uttarakhand',
    deity: 'Lord Shiva',
    deityGroup: 'Shiva',
    era: 'Ancient',
    category: 'Char Dham',
    lat: 30.7352,
    lon: 79.0669,
    image: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/5/56/Kedarnath_Temple_in_Rainy_season.jpg/1280px-Kedarnath_Temple_in_Rainy_season.jpg?utm_source=commons.wikimedia.org&utm_campaign=index&utm_content=thumbnail',
    bestTime: 'May – Jun & Sep – Oct (Closed in Winter)',
    highlights: 'Highest Jyotirlinga (3,583 m) in the Garhwal Himalayas near Mandakini River.',
    fullStory:
      'Originally built by the Pandavas to seek Lord Shiva’s forgiveness after the Kurukshetra war, the current massive stone structure stands resilient at 3,583 meters amidst snow-capped Himalayan peaks.',
    saintName: 'Adi Shankaracharya (788–820 CE)',
    saintStory:
      'At age 32, after reviving Sanatana Dharma across the length and breadth of India and establishing the four mathas, Adi Shankaracharya restored the Kedarnath shrine and attained Mahasamadhi just behind the temple.',
    hasDirectAirport: false,
    airportName: 'Jolly Grant Airport',
    airportCode: 'DED',
    airportCity: 'Dehradun',
    airportDistanceKm: 238,
  },
  {
    id: 'annavaram',
    name: 'Sri Veera Venkata Satyanarayana Temple',
    city: 'Annavaram',
    state: 'Andhra Pradesh',
    deity: 'Lord Satyanarayana Swamy (Vishnu)',
    deityGroup: 'Vishnu',
    era: 'Ancient',
    category: 'Iconic Heritage',
    lat: 17.2825,
    lon: 82.4006,
    image: 'https://utsav.gov.in/public/uploads/event_picture_image/event_2062/17160253231021081410.png',
    bestTime: 'Oct – Mar · 5:30 AM – 9:00 PM',
    highlights: 'Famous Ratnagiri Hill temple overlooking the Pampa River.',
    fullStory:
      'Built in 1891 on Ratnagiri Hill in the shape of a chariot with four wheels, Annavaram represents the Trimurtis—Brahma at the base, Shiva in the middle, and Lord Satyanarayana at the summit—renowned for the Satyanarayana Vratam.',
    saintName: 'Raja I. V. Ramarayanam & Sri Meru',
    saintStory:
      'Legend tells that Ratnakara (son of Meru) performed penance here and Lord Vishnu blessed the hill as Ratnagiri; in 1891, zamindar Raja Inuganti Venkata Ramarayanam was guided by a divine dream to unearth the idol and build the hill shrine.',
    hasDirectAirport: false,
    airportName: 'Rajahmundry Airport',
    airportCode: 'RJA',
    airportCity: 'Rajahmundry',
    airportDistanceKm: 82,
  },
  {
    id: 'kanakadurga',
    name: 'Kanaka Durga Temple (Indrakeeladri)',
    city: 'Vijayawada',
    state: 'Andhra Pradesh',
    deity: 'Goddess Kanaka Durga',
    deityGroup: 'Devi',
    era: 'Ancient',
    category: 'Shakti Peetha',
    lat: 16.5153,
    lon: 80.6061,
    image: 'https://upload.wikimedia.org/wikipedia/commons/b/ba/Kanakadurga_Temple_gopuram.jpg?utm_source=en.wikipedia.org&utm_campaign=index&utm_content=original',
    bestTime: 'Oct (Dasara) & Nov – Feb · 4:00 AM – 10:00 PM',
    highlights: 'Sacred hill shrine beside the Krishna River and Prakasam Barrage.',
    fullStory:
      'Perched atop Indrakeeladri Hill where Arjuna performed penance for the Pashupatastra, this Swayambhu shrine of Goddess Kanaka Durga is one of Andhra Pradesh’s greatest centers of Navaratri worship.',
    saintName: 'Adi Shankaracharya & Indrakeela',
    saintStory:
      'Sage Indrakeela transformed himself into a hill so Maa Durga could rest atop him after slaying Mahishasura. Later, Adi Shankaracharya visited Indrakeeladri and installed the sacred Sri Chakra inside the sanctum.',
    hasDirectAirport: true,
    airportName: 'Vijayawada International Airport',
    airportCode: 'VGA',
    airportCity: 'Vijayawada',
    airportDistanceKm: 22,
  },
  {
    id: 'simhachalam',
    name: 'Sri Varaha Lakshmi Narasimha Temple',
    city: 'Visakhapatnam',
    state: 'Andhra Pradesh',
    deity: 'Lord Narasimha (Vishnu)',
    deityGroup: 'Vishnu',
    era: 'Ancient',
    category: 'Iconic Heritage',
    lat: 17.7664,
    lon: 83.2504,
    image: 'https://upload.wikimedia.org/wikipedia/commons/1/18/Simhachalam_temple_from_a_hilltop.jpg?utm_source=en.wikipedia.org&utm_campaign=index&utm_content=original',
    bestTime: 'Oct – Mar · Chandanotsavam (Apr/May)',
    highlights: '11th-century Kalinga-style hilltop shrine covered in sandalwood paste.',
    fullStory:
      'Located on Simhagiri Hill, this 11th-century Kalinga-architecture shrine houses a rare combined form of Varaha and Narasimha. The deity remains covered in cooling sandalwood paste all year, revealed in true form (Nijaroopa Darshan) only on Akshaya Tritiya.',
    saintName: 'Bhakta Prahlada & Narahari Tirtha',
    saintStory:
      'Revered as the spot where Lord Narasimha rescued Bhakta Prahlada. In the 13th century, Madhwa saint-statesman Sri Narahari Tirtha served here and composed foundational devotional works.',
    hasDirectAirport: true,
    airportName: 'Visakhapatnam International Airport',
    airportCode: 'VTZ',
    airportCity: 'Visakhapatnam',
    airportDistanceKm: 14,
  },
  {
    id: 'srisailam',
    name: 'Mallikarjuna Jyotirlinga Temple',
    city: 'Srisailam',
    state: 'Andhra Pradesh',
    deity: 'Lord Mallikarjuna (Shiva) & Bhramaramba Devi',
    deityGroup: 'Shiva',
    era: 'Ancient',
    category: 'Jyotirlinga',
    lat: 16.0736,
    lon: 78.8685,
    image: 'https://static.toiimg.com/thumb/46918850/POI-2-Srisilam-Mallikarjunam_ed.jpg?width=1200&height=900',
    bestTime: 'Oct – Mar · Maha Shivaratri',
    highlights: 'Rare shrine uniting both a Jyotirlinga and a Maha Shakti Peetha.',
    fullStory:
      'Set amidst the Nallamala forests above the Krishna River, Srisailam is uniquely revered as both the 2nd Jyotirlinga (Mallikarjuna) and a Shakti Peetha (Bhramaramba Devi), fortified with sculpted stone walls by the Vijayanagara empire.',
    saintName: 'Adi Shankaracharya & Akka Mahadevi',
    saintStory:
      'Adi Shankaracharya composed his celebrated Shivananda Lahari here in Srisailam. 12th-century Kannada poet-saint Akka Mahadevi also spent her final years meditating in the sacred caves of Srisailam.',
    hasDirectAirport: false,
    airportName: 'Rajiv Gandhi International Airport',
    airportCode: 'HYD',
    airportCity: 'Hyderabad',
    airportDistanceKm: 215,
  },
  {
    id: 'draksharamam',
    name: 'Bheemeswara Swamy Temple (Pancharama)',
    city: 'Draksharamam',
    state: 'Andhra Pradesh',
    deity: 'Lord Bhimeswara (Shiva)',
    deityGroup: 'Shiva',
    era: 'Ancient',
    category: 'Iconic Heritage',
    lat: 16.7915,
    lon: 82.0637,
    image: 'https://upload.wikimedia.org/wikipedia/commons/7/7a/Draksharama_temple%2C_Draksharamam.jpg?utm_source=en.wikipedia.org&utm_campaign=index&utm_content=original',
    bestTime: 'Oct – Mar · 6:00 AM – 8:00 PM',
    highlights: 'One of the 5 sacred Pancharama Kshetras with a 14-ft Spatika Lingam.',
    fullStory:
      'Built by Eastern Chalukya king Bhima I in the 9th–10th century, Draksharamam features a two-storey sanctum housing a colossal 14-foot white-and-black crystal Shiva Lingam from the legendary Tarakasura Atma Lingam.',
    saintName: 'Sage Vyasa & Srinatha',
    saintStory:
      'Tradition holds that Sage Vedavyasa worshipped here, and 15th-century Telugu poet Srinatha immortalized the temple’s glory in his Bhimeswara Puranam.',
    hasDirectAirport: false,
    airportName: 'Rajahmundry Airport',
    airportCode: 'RJA',
    airportCity: 'Rajahmundry',
    airportDistanceKm: 65,
  },
  {
    id: 'kashi',
    name: 'Kashi Vishwanath Temple',
    city: 'Varanasi',
    state: 'Uttar Pradesh',
    deity: 'Lord Vishwanath (Shiva)',
    deityGroup: 'Shiva',
    era: 'Ancient',
    category: 'Jyotirlinga',
    lat: 25.3109,
    lon: 83.0107,
    image: 'https://upload.wikimedia.org/wikipedia/commons/f/ff/Kashi_Vishwanath.jpg?utm_source=en.wikipedia.org&utm_campaign=index&utm_content=original',
    bestTime: 'Oct – Mar · Ganga Aarti & Mangala Aarti',
    highlights: 'Golden-spired Jyotirlinga along the sacred ghats of the Ganga.',
    fullStory:
      'Standing on the western bank of the sacred Ganga in the world’s oldest living city, Kashi Vishwanath was rebuilt in 1780 by Maharani Ahilyabai Holkar and connects directly to the river via the 2021 Kashi Vishwanath Corridor.',
    saintName: 'Adi Shankaracharya, Kabir & Tailanga Swami',
    saintStory:
      'Kashi has been the spiritual home of Adi Shankaracharya, Sant Kabir, Goswami Tulsidas, and 19th-century Siddha yogi Tailanga Swami—who meditated on the ghats and was revered by Sri Ramakrishna Paramahamsa as "the walking Shiva of Varanasi."',
    hasDirectAirport: true,
    airportName: 'Lal Bahadur Shastri Airport',
    airportCode: 'VNS',
    airportCity: 'Varanasi',
    airportDistanceKm: 26,
  },
  {
    id: 'brihadeeswarar',
    name: 'Brihadeeswarar Temple (Big Temple)',
    city: 'Thanjavur',
    state: 'Tamil Nadu',
    deity: 'Lord Brihadeeswarar (Shiva)',
    deityGroup: 'Shiva',
    era: 'Ancient',
    category: 'Iconic Heritage',
    lat: 10.7828,
    lon: 79.1318,
    image: 'https://cdn.britannica.com/66/250066-050-B34A9532/Brihadishvara-Temple-Thanjavur-Tamil-Nadu-India.jpg',
    bestTime: 'Nov – Feb · 6:00 AM – 8:30 PM',
    highlights: 'UNESCO World Heritage Chola granite marvel with a 216-ft Vimana.',
    fullStory:
      'Completed in 1010 CE by Rajaraja Chola I, this engineering marvel uses interlocking granite blocks with zero mortar and is crowned by an 80-ton monolithic stone cupola atop its 216-foot vimana.',
    saintName: 'Karuvurar Siddhar',
    saintStory:
      'Mystic Tamil Siddhar saint Karuvurar (one of the 18 Siddhars) was the spiritual preceptor to Emperor Rajaraja Chola and performed the yogic consecration of the massive Brihadeeswarar Lingam; a dedicated shrine for him stands inside the complex.',
    hasDirectAirport: false,
    airportName: 'Tiruchirappalli International Airport',
    airportCode: 'TRZ',
    airportCity: 'Tiruchirappalli',
    airportDistanceKm: 61,
  },
  {
    id: 'jagannath',
    name: 'Shree Jagannath Temple',
    city: 'Puri',
    state: 'Odisha',
    deity: 'Lord Jagannath (Vishnu), Balabhadra & Subhadra',
    deityGroup: 'Vishnu',
    era: 'Ancient',
    category: 'Char Dham',
    lat: 19.8049,
    lon: 85.8179,
    image: 'https://upload.wikimedia.org/wikipedia/commons/b/b7/Shri_Jagannath_temple.jpg?utm_source=en.wikipedia.org&utm_campaign=index&utm_content=original',
    bestTime: 'Oct – Feb · Rath Yatra (Jun/Jul)',
    highlights: 'Eastern Char Dham famed for Mahaprasad and the annual Rath Yatra.',
    fullStory:
      'Built in the 12th century by King Anantavarman Chodaganga Deva, the temple houses unique wooden deities renewed every 12–19 years (Nabakalebara) and is famous for the Neelachakra flag that always flies opposite the wind.',
    saintName: 'Sri Chaitanya Mahaprabhu (1486–1534)',
    saintStory:
      '16th-century Bhakti saint Sri Chaitanya Mahaprabhu spent the last 18 years of his life in Puri immersed in ecstatic sankirtana before Lord Jagannath, teaching universal love and devotion through the Hare Krishna Mahamantra.',
    hasDirectAirport: false,
    airportName: 'Biju Patnaik International Airport',
    airportCode: 'BBI',
    airportCity: 'Bhubaneswar',
    airportDistanceKm: 60,
  },
  {
    id: 'somnath',
    name: 'Somnath Jyotirlinga Temple',
    city: 'Prabhas Patan (Veraval)',
    state: 'Gujarat',
    deity: 'Lord Somnath (Shiva)',
    deityGroup: 'Shiva',
    era: 'Ancient',
    category: 'Jyotirlinga',
    lat: 20.888,
    lon: 70.4012,
    image: 'https://upload.wikimedia.org/wikipedia/commons/1/10/Somanath_mandir_%28cropped%29.jpg?utm_source=en.wikipedia.org&utm_campaign=index&utm_content=original',
    bestTime: 'Oct – Mar · Evening Light & Sound Show',
    highlights: 'First of the 12 Adi Jyotirlingas overlooking the Arabian Sea.',
    fullStory:
      'Worshipped since Vedic times as the first Jyotirlinga, Somnath stands at the Triveni Sangam where there is an unbroken stretch of sea all the way to Antarctica (marked by the Baan Stambha pillar). Rebuilt seven times, the present Chaulukya-style temple was consecrated in 1951.',
    saintName: 'Chandra Deva & Sardar Vallabhbhai Patel',
    saintStory:
      'According to the Shiva Purana, the Moon God (Chandra) performed severe penance here to regain his radiance and was blessed by Lord Shiva as Someshwara. In modern times, Sardar Vallabhbhai Patel spearheaded its historic reconstruction.',
    hasDirectAirport: false,
    airportName: 'Diu Airport / Keshod Airport',
    airportCode: 'DIU',
    airportCity: 'Diu',
    airportDistanceKm: 85,
  },
  {
    id: 'rameswaram',
    name: 'Ramanathaswamy Temple',
    city: 'Rameswaram',
    state: 'Tamil Nadu',
    deity: 'Lord Ramanathaswamy (Shiva)',
    deityGroup: 'Shiva',
    era: 'Ancient',
    category: 'Char Dham',
    lat: 9.2881,
    lon: 79.3174,
    image: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/8/84/Ramanathaswamy_temple7.JPG/960px-Ramanathaswamy_temple7.JPG?utm_source=en.wikipedia.org&utm_campaign=index&utm_content=thumbnail',
    bestTime: 'Oct – Apr · 22 Sacred Theertham Wells',
    highlights: 'Longest pillared temple corridor in the world & Southern Char Dham.',
    fullStory:
      'Consecrated by Lord Rama Himself before crossing to Lanka (and again after returning), the temple features the world’s longest temple corridor (1,212 carved granite pillars) and 22 sacred purifying water wells (Theerthams).',
    saintName: 'Lord Sri Rama, Hanuman & Swami Vivekananda',
    saintStory:
      'Sri Rama worshipped the sand Lingam (Ramalingam) shaped by Maa Sita while Hanuman brought the Vishwalingam from Kailash. Centuries later, Swami Vivekananda first stepped back onto Indian soil near Rameswaram in 1897 after his historic Chicago address.',
    hasDirectAirport: false,
    airportName: 'Madurai Airport',
    airportCode: 'IXM',
    airportCity: 'Madurai',
    airportDistanceKm: 175,
  },
  {
    id: 'goldentemple',
    name: 'Sri Harmandir Sahib (Golden Temple)',
    city: 'Amritsar',
    state: 'Punjab',
    deity: 'Guru Granth Sahib',
    deityGroup: 'All',
    era: 'Ancient',
    category: 'Iconic Heritage',
    lat: 31.62,
    lon: 74.8765,
    image: 'https://upload.wikimedia.org/wikipedia/commons/9/94/The_Golden_Temple_of_Amrithsar_7.jpg?utm_source=en.wikipedia.org&utm_campaign=index&utm_content=original',
    bestTime: 'Oct – Mar · Open 24 Hours',
    highlights: 'Holiest Sikh shrine surrounded by the Amrit Sarovar & free Langar.',
    fullStory:
      'Designed with four entrances facing all four directions to welcome every human being regardless of caste or creed, Sri Harmandir Sahib sits in the center of the sacred Amrit Sarovar and serves free Langar meals to over 100,000 visitors daily.',
    saintName: 'Sri Guru Arjan Dev Ji & Baba Buddha Ji',
    saintStory:
      'Fifth Sikh Guru Sri Guru Arjan Dev Ji completed Harmandir Sahib in 1604, compiled the Adi Granth, and appointed revered elder saint Baba Buddha Ji as the first Granthi.',
    hasDirectAirport: true,
    airportName: 'Sri Guru Ram Dass Jee Intl Airport',
    airportCode: 'ATQ',
    airportCity: 'Amritsar',
    airportDistanceKm: 13,
  },
  {
    id: 'vaishnodevi',
    name: 'Shri Mata Vaishno Devi Shrine',
    city: 'Katra',
    state: 'Jammu & Kashmir',
    deity: 'Mata Vaishno Devi',
    deityGroup: 'Devi',
    era: 'Ancient',
    category: 'Shakti Peetha',
    lat: 33.0308,
    lon: 74.949,
    image: 'https://substackcdn.com/image/fetch/$s_!nMlI!,f_auto,q_auto:good,fl_progressive:steep/https%3A%2F%2Fsubstack-post-media.s3.amazonaws.com%2Fpublic%2Fimages%2F8b7931c1-b550-44b2-935e-80be13f08f29_826x508.jpeg',
    bestTime: 'Mar – Oct · Navaratri Yatra',
    highlights: 'Sacred Trikuta Hills cave shrine reached via a 12 km yatra from Katra.',
    fullStory:
      'Inside the Holy Cave at 5,200 feet in the Trikuta Mountains, Mata Vaishno Devi manifests as three natural rock Pindis representing Maha Kali, Maha Lakshmi, and Maha Saraswati.',
    saintName: 'Pandit Shridhar & Baba Dhansar',
    saintStory:
      'Devout Brahmin Pandit Shridhar of Hansali village was blessed by Mata Vaishno Devi in person after hosting a bhandara for the entire village, revealing the sacred mountain cave to humanity.',
    hasDirectAirport: false,
    airportName: 'Jammu Airport',
    airportCode: 'IXJ',
    airportCity: 'Jammu',
    airportDistanceKm: 50,
  },
];

type VoiceLangCode = 'en-IN' | 'hi-IN' | 'te-IN' | 'ta-IN' | 'kn-IN' | 'ml-IN';

const VOICE_LANGUAGES: { code: VoiceLangCode; label: string; native: string }[] = [
  { code: 'en-IN', label: 'English (India)', native: 'English (India)' },
  { code: 'hi-IN', label: 'Hindi', native: 'हिन्दी' },
  { code: 'te-IN', label: 'Telugu', native: 'తెలుగు' },
  { code: 'ta-IN', label: 'Tamil', native: 'தமிழ்' },
  { code: 'kn-IN', label: 'Kannada', native: 'ಕನ್ನಡ' },
  { code: 'ml-IN', label: 'Malayalam', native: 'മലയാളം' },
];

const MANTRA_TRANSLATIONS: Record<
  string,
  Record<VoiceLangCode, { mantra: string; meaning: string }>
> = {
  vishnu: {
    'en-IN': {
      mantra: 'Om Namo Bhagavate Vasudevaya',
      meaning: 'I bow to Lord Vasudeva, the indwelling Supreme Being who sustains righteousness and cosmic order.',
    },
    'hi-IN': {
      mantra: 'ॐ नमो भगवते वासुदेवाय',
      meaning: 'मैं सर्वव्यापी भगवान वासुदेव को नमन करता हूँ, जो धर्म और ब्रह्मांड के रक्षक हैं।',
    },
    'te-IN': {
      mantra: 'ఓం నమో భగవతే వాసుదేవాయ',
      meaning: 'ధర్మాన్ని, సృష్టిని రక్షించే సర్వాంతర్యామి శ్రీ వాసుదేవునికి నా నమస్కారములు.',
    },
    'ta-IN': {
      mantra: 'ஓம் நமோ பகவதே வாசுதேவாய',
      meaning: 'தர்மத்தையும் பிரபஞ்சத்தையும் காக்கும் பரம்பொருளான ஸ்ரீ வாசுதேவரை வணங்குகிறேன்.',
    },
    'kn-IN': {
      mantra: 'ಓಂ ನಮೋ ಭಗವತೇ ವಾಸುದೇವಾಯ',
      meaning: 'ಧರ್ಮ ಮತ್ತು ಸೃಷ್ಟಿಯನ್ನು ಕಾಪಾಡುವ ಸರ್ವಾಂತರ್ಯಾಮಿ ಶ್ರೀ ವಾಸುದೇವರಿಗೆ ನನ್ನ ನಮಸ್ಕಾರಗಳು.',
    },
    'ml-IN': {
      mantra: 'ഓം നമോ ഭഗവതേ വാസുദേവായ',
      meaning: 'ധർമ്മത്തെയും പ്രപഞ്ചത്തെയും സംരക്ഷിക്കുന്ന സർവ്വവ്യാപിയായ ഭഗവാൻ വാസുദേവനെ ഞാൻ നമിക്കുന്നു.',
    },
  },
  shiva: {
    'en-IN': {
      mantra: 'Om Namah Shivaya',
      meaning: 'Salutations to the auspicious One who dissolves illusion and grants inner stillness and liberation.',
    },
    'hi-IN': {
      mantra: 'ॐ नमः शिवाय',
      meaning: 'मैं परम कल्याणकारी भगवान शिव को नमन करता हूँ, जो अज्ञान को मिटाकर शांति और मोक्ष प्रदान करते हैं।',
    },
    'te-IN': {
      mantra: 'ఓం నమః శివాయ',
      meaning: 'అజ్ఞానాన్ని తొలగించి శాంతిని, మోక్షాన్ని ప్రసాదించే పరమశివునికి నా నమస్కారములు.',
    },
    'ta-IN': {
      mantra: 'ஓம் நமசிவாய',
      meaning: 'மாயையை நீக்கி மன அமைதியும் முக்தியும் அருளும் சிவபெருமானை வணங்குகிறேன்.',
    },
    'kn-IN': {
      mantra: 'ಓಂ ನಮಃ ಶಿವಾಯ',
      meaning: 'ಅಜ್ಞಾನವನ್ನು ಅಳಿಸಿ ಆಂತರಿಕ ಶಾಂತಿ ಮತ್ತು ಮೋಕ್ಷವನ್ನು ನೀಡುವ ಪರಮಶಿವನಿಗೆ ನಮಸ್ಕಾರಗಳು.',
    },
    'ml-IN': {
      mantra: 'ഓം നമഃ ശിവായ',
      meaning: 'അജ്ഞാനത്തെ അകറ്റി ശാന്തിയും മോക്ഷവും നൽകുന്ന പരമശിവനെ ഞാൻ നമിക്കുന്നു.',
    },
  },
  devi: {
    'en-IN': {
      mantra: 'Sarva Mangala Mangalye Shive Sarvartha Sadhike',
      meaning: 'O auspicious Mother, bestower of all blessings, refuge of the universe, we bow to You.',
    },
    'hi-IN': {
      mantra: 'सर्वमङ्गलमाङ्गल्ये शिवे सर्वार्थसाधिके',
      meaning: 'हे सब मंगलों का मंगल करने वाली कल्याणकारी माँ, सभी कार्यों को सिद्ध करने वाली देवी, हम आपको प्रणाम करते हैं।',
    },
    'te-IN': {
      mantra: 'సర్వ మంగళ మాంగల్యే శివే సర్వార్థ సాధికే',
      meaning: 'సకల శుభాలను, సకల సిద్ధులను ప్రసాదించే ఓ జగజ్జననీ, నీకు మా నమస్కారములు.',
    },
    'ta-IN': {
      mantra: 'சர்வ மங்கள மாங்கல்யே சிவே சர்வார்த்த சாதிகே',
      meaning: 'அனைத்து மங்களங்களையும் அருளும் தாயே, அனைத்து நலன்களையும் தரும் அன்னையே, உம்மை வணங்குகிறோம்.',
    },
    'kn-IN': {
      mantra: 'ಸರ್ವ ಮಂಗಳ ಮಾಂಗಲ್ಯೇ ಶಿವೇ ಸರ್ವಾರ್ಥ ಸಾಧಿಕೇ',
      meaning: 'ಸಕಲ ಮಂಗಳಗಳನ್ನು ಕರುಣಿಸುವ ಮತ್ತು ಸಕಲ ಇಷ್ಟಾರ್ಥಗಳನ್ನು ನೆರವೇರಿಸುವ ಜಗನ್ಮಾತೆಗೆ ನಮ್ಮ ನಮಸ್ಕಾರಗಳು.',
    },
    'ml-IN': {
      mantra: 'സർവ്വ മംഗള മാംഗല്യേ ശിവേ സർവ്വാർത്ഥ സാധികേ',
      meaning: 'എല്ലാ മംഗളങ്ങളും അനുഗ്രഹങ്ങളും നൽകുന്ന ജഗദംബികയായ അമ്മേ, ഞങ്ങൾ അങ്ങയെ നമിക്കുന്നു.',
    },
  },
  ganesha: {
    'en-IN': {
      mantra: 'Om Gam Ganapataye Namah',
      meaning: 'Salutations to Lord Ganesha, invoked before every auspicious journey, prayer, and endeavor.',
    },
    'hi-IN': {
      mantra: 'ॐ गं गणपतये नमः',
      meaning: 'सभी विघ्नों को हरने वाले और हर शुभ कार्य के प्रथम पूज्य भगवान गणेश को नमन।',
    },
    'te-IN': {
      mantra: 'ఓం గం గణపతయే నమః',
      meaning: 'సకల విఘ్నాలను తొలగించి శుభాలను ప్రసాదించే శ్రీ మహా గణపతికి నా నమస్కారములు.',
    },
    'ta-IN': {
      mantra: 'ஓம் கம் கணபதயே நமஹ',
      meaning: 'தடைகளை நீக்கி சகல நலன்களையும் தரும் விநாயகப் பெருமானை வணங்குகிறேன்.',
    },
    'kn-IN': {
      mantra: 'ಓಂ ಗಂ ಗಣಪತಯೇ ನಮಃ',
      meaning: 'ಸಕಲ ವಿಘ್ನಗಳನ್ನು ನಿವಾರಿಸುವ ವಿಘ್ನೇಶ್ವರ ಶ್ರೀ ಗಣಪತಿಗೆ ನನ್ನ ನಮಸ್ಕಾರಗಳು.',
    },
    'ml-IN': {
      mantra: 'ഓം ഗം ഗണപതയേ നമഃ',
      meaning: 'എല്ലാ തടസ്സങ്ങളും നീക്കി ശുഭം നൽകുന്ന ശ്രീ മഹാഗണപതിയെ ഞാൻ നമിക്കുന്നു.',
    },
  },
  hanuman: {
    'en-IN': {
      mantra: 'Om Hanumate Namah',
      meaning: 'Salutations to Hanuman, son of Vayu, whose devotion to Sri Rama grants fearlessness and strength.',
    },
    'hi-IN': {
      mantra: 'ॐ हनुमते नमः',
      meaning: 'श्री राम के परम भक्त पवनपुत्र हनुमान जी को नमन, जिनकी भक्ति से भय मिटता है और बल प्राप्त होता है।',
    },
    'te-IN': {
      mantra: 'ఓం హనుమతే నమః',
      meaning: 'శ్రీరామ భక్తుడైన ఆంజనేయ స్వామికి నమస్కారములు. నీ భక్తి మాకు ధైర్యాన్ని, బలాన్ని ప్రసాదించుగాక.',
    },
    'ta-IN': {
      mantra: 'ஓம் ஹனுமதே நமஹ',
      meaning: 'ஸ்ரீராம பக்தரான அனுமனை வணங்குகிறேன். அவர் அருளால் அச்சமின்மையும் வலிமையும் கிடைக்கும்.',
    },
    'kn-IN': {
      mantra: 'ಓಂ ಹನುಮತೇ ನಮಃ',
      meaning: 'ಶ್ರೀರಾಮ ಭಕ್ತ ವಾಯುಪುತ್ರ ಹನುಮಂತನಿಗೆ ನಮಸ್ಕಾರಗಳು. ಆತನ ಭಕ್ತಿ ನಮಗೆ ಧೈರ್ಯ ಮತ್ತು ಶಕ್ತಿಯನ್ನು ನೀಡಲಿ.',
    },
    'ml-IN': {
      mantra: 'ഓം ഹനുമതേ നമഃ',
      meaning: 'ശ്രീരാമഭക്തനായ വായുപുത്രൻ ഹനുമാനെ നമിക്കുന്നു. അങ്ങയുടെ കൃപ നിർഭയത്വവും ശക്തിയും നൽകട്ടെ.',
    },
  },
  murugan: {
    'en-IN': {
      mantra: 'Om Saravanabhava',
      meaning: 'Sacred six-syllable mantra invoking the six-faced Lord who destroys negativity and ignorance.',
    },
    'hi-IN': {
      mantra: 'ॐ शरवणभव',
      meaning: 'षडानन भगवान कार्तिकेय का पावन मंत्र, जो नकारात्मकता और अज्ञान का नाश करता है।',
    },
    'te-IN': {
      mantra: 'ఓం శరవణభవ',
      meaning: 'అజ్ఞానాన్ని, ప్రతికూలతను తొలగించే షణ్ముఖుడైన శ్రీ సుబ్రహ్మణ్యేశ్వర స్వామిని స్మరిస్తున్నాను.',
    },
    'ta-IN': {
      mantra: 'ஓம் சரவணபவ',
      meaning: 'அறியாமையையும் தீமையையும் அழித்து ஞானம் அருளும் ஆறுமுகப் பெருமானின் ஆறெழுத்து மந்திரம்.',
    },
    'kn-IN': {
      mantra: 'ಓಂ ಶರವಣಭವ',
      meaning: 'ಅಜ್ಞಾನ ಮತ್ತು ನಕಾರಾತ್ಮಕತೆಯನ್ನು ನಾಶಪಡಿಸುವ ಷಣ್ಮುಖ ಶ್ರೀ ಸುಬ್ರಹ್ಮಣ್ಯ ಸ್ವಾಮಿಯ ಪವಿತ್ರ ಮಂತ್ರ.',
    },
    'ml-IN': {
      mantra: 'ഓം ശരവണഭവ',
      meaning: 'അജ്ഞാനത്തെയും തിന്മയെയും അകറ്റി ജ്ഞാനം നൽകുന്ന ശ്രീ സുബ്രഹ്മണ്യ സ്വാമിയുടെ പുണ്യമന്ത്രം.',
    },
  },
};

const CATEGORIES = [
  'All',
  'Nearby (<120 km)',
  'Long-Distance',
  'Ancient',
  'Modern',
  'Jyotirlinga',
  'Divya Desam',
  'Shakti Peetha',
  'Char Dham',
] as const;

export default function TemplesPage() {
  const nav = useNavigate();
  const user = useMap((s) => s.user);
  const selectOnMap = useMap((s) => s.select);
  const { status: geoStatus, error: geoError, locate } = useGeolocation();

  const [activeTab, setActiveTab] = useState<'temples' | 'gods' | 'dharma'>('temples');
  const [standingAddress, setStandingAddress] = useState<string>('');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>('All');
  const [liveResults, setLiveResults] = useState<GeoPlace[]>([]);
  const [searchingLive, setSearchingLive] = useState(false);
  const [liveMsg, setLiveMsg] = useState<string | null>(null);

  // Full Temple & Saint History Modal state
  const [selectedTemple, setSelectedTemple] = useState<(TempleItem & { distanceKm: number | null }) | null>(null);
  const [aiTitle, setAiTitle] = useState<string | null>(null);
  const [aiStory, setAiStory] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [voiceLang, setVoiceLang] = useState<VoiceLangCode>('en-IN');
  const appLang = useI18nStore((s) => s.lang);
  useEffect(() => {
    const map: Record<string, VoiceLangCode> = {
      en: 'en-IN', hi: 'hi-IN', te: 'te-IN', ta: 'ta-IN', kn: 'kn-IN', ml: 'ml-IN',
    };
    if (map[appLang]) setVoiceLang(map[appLang]);
  }, [appLang]);
  const [voiceRate, setVoiceRate] = useState<number>(0.8);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [availableVoices, setAvailableVoices] = useState<SpeechSynthesisVoice[]>([]);

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const loadVoices = () => setAvailableVoices(window.speechSynthesis.getVoices() || []);
    loadVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', loadVoices);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', loadVoices);
      window.speechSynthesis.cancel();
    };
  }, []);

  useEffect(() => {
    if (!user) locate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!user) return;
    let active = true;
    api
      .reverse(user.lat, user.lon)
      .then((res) => {
        if (!active) return;
        const p = res.data.place;
        setStandingAddress(p?.display_name || p?.name || `${user.lat.toFixed(4)}, ${user.lon.toFixed(4)}`);
      })
      .catch(() => {
        if (active) setStandingAddress(`${user.lat.toFixed(4)}, ${user.lon.toFixed(4)}`);
      });
    return () => {
      active = false;
    };
  }, [user]);

  const enrichedTemples = useMemo(() => {
    const withDist = FAMOUS_TEMPLES.map((t) => {
      const distanceKm = user ? haversineKm({ lat: user.lat, lon: user.lon }, { lat: t.lat, lon: t.lon }) : null;
      return { ...t, distanceKm };
    });
    if (user) {
      withDist.sort((a, b) => (a.distanceKm ?? 99999) - (b.distanceKm ?? 99999));
    }
    return withDist;
  }, [user]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return enrichedTemples.filter((t) => {
      if (category === 'Nearby (<120 km)' && (t.distanceKm === null || t.distanceKm >= SHORT_DISTANCE_KM)) return false;
      if (category === 'Long-Distance' && t.distanceKm !== null && t.distanceKm < SHORT_DISTANCE_KM) return false;
      if ((category === 'Ancient' || category === 'Modern') && t.era !== category) return false;
      if (
        category !== 'All' &&
        category !== 'Nearby (<120 km)' &&
        category !== 'Long-Distance' &&
        category !== 'Ancient' &&
        category !== 'Modern' &&
        t.category !== category
      ) {
        return false;
      }
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.city.toLowerCase().includes(q) ||
        t.state.toLowerCase().includes(q) ||
        t.deity.toLowerCase().includes(q) ||
        t.deityGroup.toLowerCase().includes(q) ||
        t.saintName.toLowerCase().includes(q)
      );
    });
  }, [enrichedTemples, query, category]);

  const nearbyTemples = useMemo(
    () => (user ? filtered.filter((t) => t.distanceKm !== null && t.distanceKm < SHORT_DISTANCE_KM) : []),
    [filtered, user],
  );
  const longDistanceTemples = useMemo(
    () => (user ? filtered.filter((t) => t.distanceKm === null || t.distanceKm >= SHORT_DISTANCE_KM) : filtered),
    [filtered, user],
  );

  function pickBestVoice(langCode: VoiceLangCode): SpeechSynthesisVoice | null {
    if (!availableVoices.length) return null;
    const prefix = langCode.split('-')[0].toLowerCase();
    const score = (v: SpeechSynthesisVoice) => {
      const l = v.lang.toLowerCase();
      let s = 0;
      if (l === langCode.toLowerCase()) s += 100;
      else if (l.startsWith(prefix)) s += 60;
      else if (l === 'en-in') s += 15;
      if (/natural|neural|google|microsoft/i.test(v.name)) s += 25;
      if (/female|heera|neerja|swara|shruti|vani|lekha|kalpana/i.test(v.name)) s += 8;
      return s;
    };
    const sorted = [...availableVoices].sort((a, b) => score(b) - score(a));
    return score(sorted[0]) > 0 ? sorted[0] : null;
  }

  function stopVoice() {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setSpeakingId(null);
  }

  async function speakMantra(id: string, text: string, langCode: VoiceLangCode = voiceLang) {
    stopVoice();
    setSpeakingId(id);
    try {
      const apiBase = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '') + '/api/v1';
      const rateParam = voiceRate < 0.85 ? '-18%' : '+0%';
      const url = `${apiBase}/tts?text=${encodeURIComponent(text)}&lang=${encodeURIComponent(langCode)}&rate=${encodeURIComponent(rateParam)}`;
      const audio = new Audio(url);
      audioRef.current = audio;
      audio.onended = () => {
        audioRef.current = null;
        setSpeakingId(null);
      };
      audio.onerror = () => {
        audioRef.current = null;
        // Fallback to browser speechSynthesis if offline
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          const u = new SpeechSynthesisUtterance(text);
          const best = pickBestVoice(langCode);
          if (best) {
            u.voice = best;
            u.lang = best.lang;
          } else {
            u.lang = langCode;
          }
          u.rate = voiceRate;
          u.onend = () => setSpeakingId(null);
          u.onerror = () => setSpeakingId(null);
          window.speechSynthesis.speak(u);
        } else {
          setSpeakingId(null);
        }
      };
      await audio.play();
    } catch {
      setSpeakingId(null);
    }
  }

  async function askAiTempleHistory(templeName: string, placeHint = '') {
    setAiTitle(templeName);
    setAiStory(null);
    setAiLoading(true);
    try {
      const apiBase = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '') + '/api/v1';
      const prompt = `Give a clear, authentic guide for devotees visiting "${templeName}"${placeHint ? ` (${placeHint})` : ''} in India:\n1) Presiding Deity & Spiritual Significance\n2) Temple History, Age & Architecture\n3) Famous Saints, Acharyas, or Sages who lived or worshipped here\n4) Best Darshan Timings, Dress Code & Nearest Railway Station / Airport.`;
      let storyText: string | null = null;

      try {
        const res = await fetch(`${apiBase}/ai/chat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ message: prompt, history: [] }),
        });
        if (res.ok) {
          const data = await res.json();
          storyText = extractAiText(data);
        }
      } catch {
        // fall through to Wikipedia full extract
      }

      if (!storyText) {
        const cleanName = templeName.replace(/\([^)]*\)/g, '').trim();
        const wikiQuery = `${cleanName} ${placeHint} temple`.trim();
        const searchRes = await fetch(
          `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(wikiQuery)}&utf8=&format=json&origin=*`,
        );
        if (searchRes.ok) {
          const searchData = await searchRes.json();
          const topTitle = searchData?.query?.search?.[0]?.title;
          if (topTitle) {
            const extRes = await fetch(
              `https://en.wikipedia.org/w/api.php?action=query&prop=extracts&explaintext=1&exchars=2200&titles=${encodeURIComponent(topTitle)}&format=json&origin=*`,
            );
            if (extRes.ok) {
              const extData = await extRes.json();
              const pages = extData?.query?.pages || {};
              const firstPage = Object.values(pages)[0] as { title?: string; extract?: string } | undefined;
              if (firstPage?.extract) {
                storyText = `${firstPage.title || topTitle}\n\n${firstPage.extract}`;
              }
            }
          }
        }
      }

      setAiStory(storyText || `Could not find extended lore for ${templeName} right now. Try searching a more specific temple name.`);
    } catch {
      setAiStory('Could not load temple history right now. Please check your connection and try again.');
    } finally {
      setAiLoading(false);
    }
  }

  async function searchAnyTempleInIndia(customQ?: string) {
    const raw = (customQ ?? query).trim();
    const q = raw || (standingAddress ? `temples near ${standingAddress.split(',')[0]}` : 'famous hindu temple');
    setSearchingLive(true);
    setLiveMsg(null);
    setActiveTab('temples');
    try {
      const searchQ = q.toLowerCase().includes('temple') ? q : `${q} temple`;
      const res = await api.search(searchQ, { country: 'in' });
      const items = res.data.results ?? [];
      setLiveResults(items);
      if (items.length === 0) {
        setLiveMsg(`No additional temples matched "${searchQ}" — try a town, district, or temple name.`);
      }
    } catch {
      setLiveMsg('Live temple search could not reach the geocoder right now. Try again in a moment.');
    } finally {
      setSearchingLive(false);
    }
  }

  function openInMap(name: string, lat: number, lon: number, address: string) {
    selectOnMap({ kind: 'search', name, lat, lon, address, zoom: 15 }, { fly: true });
    nav('/map');
  }

  function openLocalRide(mode: 'bike' | 'auto' | 'car', name: string, lat: number, lon: number) {
    selectOnMap({ kind: 'search', name, lat, lon, address: `${name} (${mode})`, zoom: 15 }, { fly: false });
    nav(`/transport?to=${encodeURIComponent(name)}&lat=${lat}&lon=${lon}&mode=${mode}`);
  }

  function googleMapsRouteUrl(lat: number, lon: number, travelmode: 'driving' | 'transit') {
    const origin = user ? `&origin=${user.lat},${user.lon}` : '';
    return `https://www.google.com/maps/dir/?api=1${origin}&destination=${lat},${lon}&travelmode=${travelmode}`;
  }

  function trainSearchUrl(city: string) {
    const from = standingAddress ? standingAddress.split(',')[0].trim() : 'your city';
    return `https://www.google.com/search?q=${encodeURIComponent(`trains from ${from} to ${city} IRCTC`)}`;
  }

  function busSearchUrl(city: string) {
    const from = standingAddress ? standingAddress.split(',')[0].trim() : 'your city';
    return `https://www.google.com/search?q=${encodeURIComponent(`bus from ${from} to ${city} redBus`)}`;
  }

  function flightSearchUrl(airportCity: string, airportCode: string) {
    const from = standingAddress ? standingAddress.split(',')[0].trim() : 'India';
    return `https://www.google.com/travel/flights?q=${encodeURIComponent(`Flights from ${from} to ${airportCity} ${airportCode}`)}`;
  }

  function renderTempleCard(t: TempleItem & { distanceKm: number | null }) {
    const isShort = t.distanceKm !== null && t.distanceKm < SHORT_DISTANCE_KM;
    return (
      <Card key={t.id} className="overflow-hidden border border-black/10 dark:border-white/10 bg-white/[0.03] p-0 flex flex-col">
        <div className="relative h-48 w-full overflow-hidden bg-slate-900">
          <img
            src={t.image}
            alt={t.name}
            loading="lazy" onError={(e) => { (e.currentTarget as HTMLImageElement).src = "https://upload.wikimedia.org/wikipedia/commons/4/4e/Tirumala_090615.jpg?utm_source=en.wikipedia.org"; }}
            className="h-full w-full object-cover transition duration-500 hover:scale-105"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/25 to-transparent" />
          <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
            <Badge className="bg-amber-500/90 text-slate-950 font-semibold border-0">{t.category}</Badge>
            <Badge className="bg-slate-900/85 text-amber-900 dark:text-amber-200 border border-amber-400/30">{t.era}</Badge>
            {t.distanceKm !== null && (
              <Badge className={isShort ? 'bg-emerald-500/90 text-slate-950 font-semibold border-0' : 'bg-sky-500/90 text-slate-950 font-semibold border-0'}>
                {formatDistance(t.distanceKm)} away
              </Badge>
            )}
          </div>
          <div className="absolute bottom-3 left-3 right-3">
            <h3 className="text-base font-bold text-slate-900 dark:text-white leading-snug">{t.name}</h3>
            <p className="text-xs text-slate-800 dark:text-slate-200 flex items-center gap-1 mt-0.5">
              <MapPin className="h-3.5 w-3.5 text-amber-700 dark:text-amber-400 shrink-0" />
              {t.city}, {t.state}
            </p>
          </div>
        </div>

        <div className="flex flex-1 flex-col gap-3 p-4">
          <div className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
            <p><span className="text-amber-800 dark:text-amber-300 font-medium">Deity:</span> {t.deity}</p>
            <p><span className="text-emerald-800 dark:text-emerald-300 font-medium">Great Saint:</span> {t.saintName}</p>
            <p><span className="text-sky-800 dark:text-sky-300 font-medium">Darshan:</span> {t.bestTime}</p>
            <p className="text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-2">{t.highlights}</p>
          </div>

          <button
            type="button"
            onClick={() => {
              setSelectedTemple(t);
              setAiStory(null);
            }}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-400/30 bg-amber-500/15 px-3 py-2 text-xs font-semibold text-amber-900 dark:text-amber-200 hover:bg-amber-500/25 transition"
          >
            <History className="h-3.5 w-3.5" /> Full Temple &amp; Saint Story
          </button>

          {isShort ? (
            <div className="mt-auto rounded-2xl border border-emerald-400/20 bg-emerald-500/10 p-3 space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
                Short-Distance Ride Options ({formatDistance(t.distanceKm!)})
              </p>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => openLocalRide('bike', t.name, t.lat, t.lon)}
                  className="flex items-center justify-center gap-1.5 rounded-xl bg-black/[0.06] dark:bg-white/10 px-2 py-2 text-xs font-medium text-white hover:bg-emerald-500/30 transition"
                >
                  <Bike className="h-3.5 w-3.5 text-emerald-800 dark:text-emerald-300" /> Bike
                </button>
                <button
                  type="button"
                  onClick={() => openLocalRide('auto', t.name, t.lat, t.lon)}
                  className="flex items-center justify-center gap-1.5 rounded-xl bg-black/[0.06] dark:bg-white/10 px-2 py-2 text-xs font-medium text-white hover:bg-emerald-500/30 transition"
                >
                  <Navigation className="h-3.5 w-3.5 text-amber-800 dark:text-amber-300" /> Auto
                </button>
                <button
                  type="button"
                  onClick={() => openLocalRide('car', t.name, t.lat, t.lon)}
                  className="flex items-center justify-center gap-1.5 rounded-xl bg-black/[0.06] dark:bg-white/10 px-2 py-2 text-xs font-medium text-white hover:bg-emerald-500/30 transition"
                >
                  <Car className="h-3.5 w-3.5 text-sky-800 dark:text-sky-300" /> Car
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-auto rounded-2xl border border-sky-400/20 bg-sky-500/10 p-3 space-y-2.5">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-800 dark:text-sky-300">
                  Long-Distance Travel {t.distanceKm !== null ? `(${formatDistance(t.distanceKm)})` : ''}
                </p>
                <p className="text-[11px] text-slate-700 dark:text-slate-300 mt-0.5">
                  {t.hasDirectAirport ? (
                    <>Direct Airport: <span className="text-emerald-800 dark:text-emerald-300 font-semibold">{t.airportName} ({t.airportCode})</span> · {t.airportDistanceKm} km</>
                  ) : (
                    <>No Direct Flight · Nearest Airport: <span className="text-amber-800 dark:text-amber-300 font-semibold">{t.airportName} ({t.airportCode})</span> · ~{t.airportDistanceKm} km from temple</>
                  )}
                </p>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <a
                  href={trainSearchUrl(t.city)}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-center gap-1.5 rounded-xl bg-black/[0.06] dark:bg-white/10 px-2 py-2 text-xs font-medium text-white hover:bg-sky-500/30 transition"
                >
                  <TrainFront className="h-3.5 w-3.5 text-sky-800 dark:text-sky-300" /> Trains
                </a>
                <a
                  href={busSearchUrl(t.city)}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-center gap-1.5 rounded-xl bg-black/[0.06] dark:bg-white/10 px-2 py-2 text-xs font-medium text-white hover:bg-sky-500/30 transition"
                >
                  <Bus className="h-3.5 w-3.5 text-amber-800 dark:text-amber-300" /> Bus
                </a>
                <a
                  href={flightSearchUrl(t.airportCity, t.airportCode)}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-center gap-1.5 rounded-xl bg-black/[0.06] dark:bg-white/10 px-2 py-2 text-xs font-medium text-white hover:bg-sky-500/30 transition"
                >
                  <Plane className="h-3.5 w-3.5 text-emerald-800 dark:text-emerald-300" /> {t.hasDirectAirport ? 'Flights' : `Fly ${t.airportCode}`}
                </a>
              </div>
            </div>
          )}

          <div className="flex items-center gap-2 pt-1">
            <Button
              variant="secondary"
              size="sm"
              className="flex-1"
              onClick={() => openInMap(t.name, t.lat, t.lon, `${t.city}, ${t.state}`)}
            >
              <Compass className="h-3.5 w-3.5" /> Locate on Map
            </Button>
            <a
              href={googleMapsRouteUrl(t.lat, t.lon, isShort ? 'driving' : 'transit')}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-black/10 dark:border-white/15 bg-black/[0.04] dark:bg-white/5 px-3 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-white/10 transition"
            >
              Directions <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </div>
      </Card>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-20">
      {/* Header & Live GPS Banner */}
      <Card className="border border-amber-400/20 bg-gradient-to-br from-amber-500/10 via-slate-900/70 to-indigo-950/60 p-4 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/30 bg-amber-500/15 px-3 py-1 text-xs font-semibold text-amber-900 dark:text-amber-200">
              <Landmark className="h-3.5 w-3.5" /> Sanatana Dharma · Ancient &amp; Modern Sacred India
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight">
              Temples of India
            </h1>
            <p className="text-sm text-slate-700 dark:text-slate-300 max-w-2xl">
              Explore every ancient and modern temple across India—complete with presiding deities, great saints who lived there, mantras, and live GPS routes from where you stand.
            </p>
          </div>

          <div className="rounded-2xl border border-black/10 dark:border-white/10 bg-slate-950/60 p-3.5 w-full lg:w-auto lg:min-w-[260px] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-sky-800 dark:text-sky-300 flex items-center gap-1.5">
                <LocateFixed className="h-3.5 w-3.5" />
                {user ? 'Your Live Location' : geoStatus === 'locating' ? 'Detecting Live GPS...' : 'GPS Not Detected'}
              </span>
              <Button size="sm" variant="secondary" onClick={() => locate()} disabled={geoStatus === 'locating'}>
                {geoStatus === 'locating' ? 'Locating...' : 'Refresh GPS'}
              </Button>
            </div>
            <p className="text-xs text-slate-700 dark:text-slate-300 line-clamp-2">
              {user
                ? standingAddress || `${user.lat.toFixed(4)}, ${user.lon.toFixed(4)}`
                : geoError || 'Tap Refresh GPS to sort temples by distance from you.'}
            </p>
          </div>
        </div>

        {/* Mode Switcher */}
        <div className="mt-5 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('temples')}
            className={`inline-flex items-center gap-2 rounded-2xl px-4 py-2 text-xs sm:text-sm font-semibold transition ${
              activeTab === 'temples' ? 'bg-amber-400 text-slate-950' : 'bg-black/[0.06] dark:bg-white/10 text-slate-800 dark:text-slate-200 hover:bg-white/15'
            }`}
          >
            <Landmark className="h-4 w-4" /> Sacred Temples &amp; Saints
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('gods')}
            className={`inline-flex items-center gap-2 rounded-2xl px-4 py-2 text-xs sm:text-sm font-semibold transition ${
              activeTab === 'gods' ? 'bg-amber-400 text-slate-950' : 'bg-black/[0.06] dark:bg-white/10 text-slate-800 dark:text-slate-200 hover:bg-white/15'
            }`}
          >
            <Flame className="h-4 w-4" /> Hindu Gods &amp; Mantras
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('dharma')}
            className={`inline-flex items-center gap-2 rounded-2xl px-4 py-2 text-xs sm:text-sm font-semibold transition ${
              activeTab === 'dharma' ? 'bg-amber-400 text-slate-950' : 'bg-black/[0.06] dark:bg-white/10 text-slate-800 dark:text-slate-200 hover:bg-white/15'
            }`}
          >
            <BookOpen className="h-4 w-4" /> 12 Jyotirlingas &amp; Yatra Guide
          </button>
        </div>

        {/* Search Bar for EVERY Temple in India */}
        <div className="mt-4 flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-600 dark:text-slate-400" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') searchAnyTempleInIndia();
              }}
              placeholder="Search ANY temple in India, saint (Ramana Maharshi), or city..."
              className="pl-10"
            />
          </div>
          <Button onClick={() => searchAnyTempleInIndia()} disabled={searchingLive}>
            {searchingLive ? <Spinner /> : <Sparkles className="h-4 w-4" />}
            Search Any Temple in India
          </Button>
          {user && (
            <Button variant="secondary" onClick={() => searchAnyTempleInIndia('temples near me')}>
              <MapPin className="h-4 w-4" /> Near Me
            </Button>
          )}
        </div>
      </Card>

      {/* TAB 1: TEMPLES & LIVE DISTANCE ROUTES */}
      {activeTab === 'temples' && (
        <>
          <div className="flex flex-wrap gap-2">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${
                  category === cat
                    ? 'bg-amber-400 text-slate-950 font-semibold'
                    : 'bg-black/[0.04] dark:bg-white/5 text-slate-700 dark:text-slate-300 hover:bg-white/10 border border-black/10 dark:border-white/10'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {(liveResults.length > 0 || liveMsg) && (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Search className="h-4 w-4 text-amber-800 dark:text-amber-300" /> Live All-India Temple Results
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setLiveResults([]);
                    setLiveMsg(null);
                  }}
                  className="text-xs text-slate-600 dark:text-slate-400 hover:text-white"
                >
                  Clear results
                </button>
              </div>
              {liveMsg && <p className="text-sm text-amber-900 dark:text-amber-200">{liveMsg}</p>}
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {liveResults.map((p, idx) => {
                  const dist = user ? haversineKm({ lat: user.lat, lon: user.lon }, { lat: p.lat, lon: p.lon }) : null;
                  const isShort = dist !== null && dist < SHORT_DISTANCE_KM;
                  return (
                    <Card key={`${p.id ?? idx}-${p.lat}`} className="border border-black/10 dark:border-white/10 bg-white/[0.04] p-4 space-y-3">
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="font-semibold text-slate-900 dark:text-white text-sm line-clamp-1">{p.name}</h3>
                          {dist !== null && (
                            <Badge className={isShort ? 'bg-emerald-500/20 text-emerald-800 dark:text-emerald-300' : 'bg-sky-500/20 text-sky-800 dark:text-sky-300'}>
                              {formatDistance(dist)}
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2 mt-1">{p.display_name}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => askAiTempleHistory(p.name, p.display_name)}
                        className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-400/30 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-900 dark:text-amber-200 hover:bg-amber-500/25 transition"
                      >
                        <History className="h-3.5 w-3.5" /> Full History &amp; Saint Info
                      </button>
                      <div className="flex flex-wrap gap-2">
                        <Button size="sm" variant="secondary" onClick={() => openInMap(p.name, p.lat, p.lon, p.display_name)}>
                          <Compass className="h-3.5 w-3.5" /> Map
                        </Button>
                        {isShort ? (
                          <>
                            <Button size="sm" variant="secondary" onClick={() => openLocalRide('bike', p.name, p.lat, p.lon)}>
                              <Bike className="h-3.5 w-3.5" /> Bike
                            </Button>
                            <Button size="sm" variant="secondary" onClick={() => openLocalRide('auto', p.name, p.lat, p.lon)}>
                              Auto
                            </Button>
                            <Button size="sm" variant="secondary" onClick={() => openLocalRide('car', p.name, p.lat, p.lon)}>
                              <Car className="h-3.5 w-3.5" /> Car
                            </Button>
                          </>
                        ) : (
                          <>
                            <a
                              href={trainSearchUrl(p.name)}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex h-8 items-center gap-1 rounded-xl bg-black/[0.06] dark:bg-white/10 px-2.5 text-xs text-white hover:bg-sky-500/30"
                            >
                              <TrainFront className="h-3.5 w-3.5" /> Trains
                            </a>
                            <a
                              href={busSearchUrl(p.name)}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex h-8 items-center gap-1 rounded-xl bg-black/[0.06] dark:bg-white/10 px-2.5 text-xs text-white hover:bg-sky-500/30"
                            >
                              <Bus className="h-3.5 w-3.5" /> Bus
                            </a>
                          </>
                        )}
                      </div>
                    </Card>
                  );
                })}
              </div>
            </section>
          )}

          {user && nearbyTemples.length > 0 && (
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Bike className="h-5 w-5 text-emerald-700 dark:text-emerald-400" /> Nearby &amp; Short-Distance Temples (&lt; {SHORT_DISTANCE_KM} km)
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-slate-400">Quick Bike, Auto &amp; Car ride options from your current location</p>
                </div>
                <Badge className="bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 border-emerald-400/30">
                  {nearbyTemples.length} nearby
                </Badge>
              </div>
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{nearbyTemples.map(renderTempleCard)}</div>
            </section>
          )}

          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Plane className="h-5 w-5 text-sky-700 dark:text-sky-400" />
                  {user ? `Long-Distance Sacred Temples (≥ ${SHORT_DISTANCE_KM} km)` : 'Famous Ancient & Modern Temples Across India'}
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Trains, Bus &amp; Direct Flights — plus Nearest Airport info &amp; full Saint biographies
                </p>
              </div>
              <Badge className="bg-sky-500/20 text-sky-800 dark:text-sky-300 border-sky-400/30">
                {longDistanceTemples.length} temples
              </Badge>
            </div>
            {filtered.length === 0 ? (
              <Card className="p-8 text-center space-y-3 text-sm text-slate-600 dark:text-slate-400">
                <p>No curated temple matched “{query}”. Tap below to locate &amp; read the history of any temple in India:</p>
                <div className="flex flex-wrap justify-center gap-2">
                  <Button onClick={() => searchAnyTempleInIndia()}>
                    <Search className="h-4 w-4" /> Locate on Map
                  </Button>
                  {query.trim() && (
                    <Button variant="secondary" onClick={() => askAiTempleHistory(query.trim())}>
                      <History className="h-4 w-4" /> Read Full History &amp; Saints
                    </Button>
                  )}
                </div>
              </Card>
            ) : (
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{longDistanceTemples.map(renderTempleCard)}</div>
            )}
          </section>
        </>
      )}

            {/* TAB 2: HINDU GODS, AVATARS & MULTI-LANGUAGE VOICE MANTRAS */}
      {activeTab === 'gods' && (
        <section className="space-y-5">
          <Card className="border border-amber-400/25 bg-slate-950/60 p-4 space-y-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-sm font-bold text-amber-800 dark:text-amber-300 flex items-center gap-2">
                  <Volume2 className="h-4 w-4" /> Multi-Language Clear Mantra Voice
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Choose your language — automatically selects the clearest natural voice on your device
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setVoiceRate(0.78)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                    voiceRate < 0.85 ? 'bg-amber-400 text-slate-950' : 'bg-black/[0.06] dark:bg-white/10 text-slate-700 dark:text-slate-300 hover:bg-white/15'
                  }`}
                >
                  Slow &amp; Clear
                </button>
                <button
                  type="button"
                  onClick={() => setVoiceRate(0.95)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                    voiceRate >= 0.85 ? 'bg-amber-400 text-slate-950' : 'bg-black/[0.06] dark:bg-white/10 text-slate-700 dark:text-slate-300 hover:bg-white/15'
                  }`}
                >
                  Normal
                </button>
                {speakingId && (
                  <Button size="sm" variant="secondary" onClick={stopVoice}>
                    <Square className="h-3 w-3 text-red-400" /> Stop
                  </Button>
                )}
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {VOICE_LANGUAGES.map((l) => (
                <button
                  key={l.code}
                  type="button"
                  onClick={() => {
                    stopVoice();
                    setVoiceLang(l.code);
                  }}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                    voiceLang === l.code
                      ? 'bg-amber-400 text-slate-950 shadow-sm'
                      : 'bg-black/[0.04] dark:bg-white/5 text-slate-800 dark:text-slate-200 border border-black/10 dark:border-white/10 hover:bg-white/10'
                  }`}
                >
                  {l.native} {l.native !== l.label ? `(${l.label})` : ''}
                </button>
              ))}
            </div>
          </Card>

          <div className="grid gap-5 md:grid-cols-2">
            {DEITY_GUIDES.map((g) => {
              const localized = MANTRA_TRANSLATIONS[g.id]?.[voiceLang] ?? {
                mantra: g.mantra,
                meaning: g.meaning,
              };
              const isSpeakingMantra = speakingId === `${g.id}-mantra`;
              const isSpeakingFull = speakingId === `${g.id}-full`;
              return (
                <Card key={g.id} className="border border-amber-400/20 bg-white/[0.03] p-5 space-y-3.5">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-amber-800 dark:text-amber-300">{g.title}</p>
                    <h2 className="text-lg font-bold text-slate-900 dark:text-white mt-0.5">{g.name}</h2>
                  </div>

                  <div className="rounded-2xl border border-amber-400/25 bg-amber-500/10 p-3.5 space-y-2.5">
                    <div className="space-y-1">
                      <p className="text-base font-bold text-amber-900 dark:text-amber-200">“{localized.mantra}”</p>
                      {voiceLang !== 'en-IN' && (
                        <p className="text-[11px] text-amber-300/80">{g.mantra}</p>
                      )}
                      <p className="text-xs text-slate-800 dark:text-slate-200 leading-relaxed">{localized.meaning}</p>
                    </div>
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() =>
                          isSpeakingMantra
                            ? stopVoice()
                            : speakMantra(`${g.id}-mantra`, localized.mantra, voiceLang)
                        }
                        className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                          isSpeakingMantra
                            ? 'bg-red-500/80 text-white'
                            : 'bg-amber-400/25 text-amber-950 dark:text-amber-100 hover:bg-amber-400/35'
                        }`}
                      >
                        {isSpeakingMantra ? <Square className="h-3 w-3" /> : <Volume2 className="h-3.5 w-3.5" />}
                        {isSpeakingMantra ? 'Stop' : 'Listen Mantra'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          isSpeakingFull
                            ? stopVoice()
                            : speakMantra(`${g.id}-full`, `${localized.mantra}. ${localized.meaning}`, voiceLang)
                        }
                        className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                          isSpeakingFull
                            ? 'bg-red-500/80 text-white'
                            : 'bg-sky-500/20 text-sky-900 dark:text-sky-200 hover:bg-sky-500/30 border border-sky-400/30'
                        }`}
                      >
                        {isSpeakingFull ? <Square className="h-3 w-3" /> : <Volume2 className="h-3.5 w-3.5" />}
                        {isSpeakingFull ? 'Stop' : 'Mantra + Meaning'}
                      </button>
                    </div>
                  </div>

                  <p className="text-xs text-slate-700 dark:text-slate-300">
                    <span className="text-sky-800 dark:text-sky-300 font-semibold">Sacred Symbols:</span> {g.symbols}
                  </p>
                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">Major Shrines Across India:</p>
                    <div className="flex flex-wrap gap-2">
                      {g.famousShrines.map((s) => (
                        <button
                          key={s.name}
                          type="button"
                          onClick={() => openInMap(s.name, s.lat, s.lon, s.city)}
                          className="inline-flex items-center gap-1 rounded-xl border border-black/10 dark:border-white/10 bg-black/[0.04] dark:bg-white/5 px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-200 hover:bg-white/10 transition"
                        >
                          <MapPin className="h-3 w-3 text-amber-700 dark:text-amber-400" /> {s.name} ({s.city})
                        </button>
                      ))}
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setQuery(g.filterKey);
                      setActiveTab('temples');
                    }}
                  >
                    <Search className="h-3.5 w-3.5" /> Find {g.filterKey} Temples
                  </Button>
                </Card>
              );
            })}
          </div>
        </section>
      )}

      {/* TAB 3: 12 JYOTIRLINGAS & YATRA ESSENTIALS */}
      {activeTab === 'dharma' && (
        <div className="space-y-6">
          <Card className="border border-amber-400/20 bg-white/[0.03] p-5 space-y-4">
            <div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">Dwadasha Jyotirlingas (12 Sacred Pillars of Light)</h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                Tap any Jyotirlinga to locate it on the map or read its full history &amp; saints.
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {JYOTIRLINGAS.map((j, i) => {
                const dist = user ? haversineKm({ lat: user.lat, lon: user.lon }, { lat: j.lat, lon: j.lon }) : null;
                return (
                  <div
                    key={j.name}
                    className="flex items-center justify-between gap-2 rounded-2xl border border-black/10 dark:border-white/10 bg-slate-950/50 p-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {i + 1}. {j.name}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-400 truncate">{j.place}</p>
                      {dist !== null && <p className="text-[11px] text-sky-800 dark:text-sky-300 mt-0.5">{formatDistance(dist)} away</p>}
                    </div>
                    <div className="flex gap-1.5">
                      <Button size="sm" variant="secondary" onClick={() => askAiTempleHistory(`${j.name} Jyotirlinga`, j.place)}>
                        <History className="h-3.5 w-3.5" />
                      </Button>
                      <Button size="sm" variant="secondary" onClick={() => openInMap(`${j.name} Jyotirlinga`, j.lat, j.lon, j.place)}>
                        <Compass className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>

          <div className="grid gap-5 md:grid-cols-2">
            <Card className="border border-black/10 dark:border-white/10 bg-white/[0.03] p-5 space-y-2.5">
              <h3 className="text-base font-bold text-amber-800 dark:text-amber-300">Temple Etiquette &amp; Yatra Tips</h3>
              <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300 list-disc pl-4">
                <li>Wear modest traditional attire (dhoti/kurta or saree/salwar) — mandatory for inner darshan at Tirumala, Rameswaram, and Padmanabhaswamy.</li>
                <li>Remove footwear at the designated shoe stand before entering the temple prakaram.</li>
                <li>Perform <strong>Pradakshina</strong> clockwise around the sanctum sanctorum.</li>
                <li>Book official darshan slots in advance on TTD (<code className="text-amber-900 dark:text-amber-200">ttdevasthanams.ap.gov.in</code>) or Shrine Board portals.</li>
              </ul>
            </Card>
            <Card className="border border-black/10 dark:border-white/10 bg-white/[0.03] p-5 space-y-2.5">
              <h3 className="text-base font-bold text-sky-800 dark:text-sky-300">Major Sacred Circuits of India</h3>
              <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300 list-disc pl-4">
                <li><strong>Char Dham (All-India):</strong> Badrinath (North), Jagannath Puri (East), Rameswaram (South), Dwarka (West).</li>
                <li><strong>Chota Char Dham (Uttarakhand):</strong> Yamunotri, Gangotri, Kedarnath, Badrinath.</li>
                <li><strong>Pancha Bhoota Stalams:</strong> Kanchipuram (Earth), Thiruvanaikaval (Water), Tiruvannamalai (Fire), Kalahasti (Air), Chidambaram (Space).</li>
                <li><strong>Pancharama Kshetras (AP):</strong> Amaravati, Bhimavaram, Palakollu, Draksharamam, Samarlakota.</li>
              </ul>
            </Card>
          </div>
        </div>
      )}

      {/* MODAL 1: CURATED TEMPLE & SAINT FULL STORY */}
      {selectedTemple && (
        <div
          className="fixed inset-0 z-[1500] flex items-center justify-center bg-black/75 p-3 sm:p-6 backdrop-blur-sm"
          onClick={() => setSelectedTemple(null)}
        >
          <div
            className="max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-amber-400/30 bg-slate-950 p-5 sm:p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap gap-1.5 mb-1.5">
                  <Badge className="bg-amber-500 text-slate-950 font-semibold">{selectedTemple.category}</Badge>
                  <Badge className="bg-black/[0.06] dark:bg-white/10 text-amber-900 dark:text-amber-200">{selectedTemple.era} Temple</Badge>
                </div>
                <h2 className="text-xl font-bold text-slate-900 dark:text-white">{selectedTemple.name}</h2>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  {selectedTemple.city}, {selectedTemple.state} · {selectedTemple.deity}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTemple(null)}
                className="rounded-full bg-black/[0.06] dark:bg-white/10 p-2 text-slate-700 dark:text-slate-300 hover:bg-white/20 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <img
              src={selectedTemple.image}
              alt={selectedTemple.name}
              className="h-52 w-full rounded-2xl object-cover border border-black/10 dark:border-white/10"
            />

            <div className="space-y-2">
              <h3 className="text-sm font-bold text-sky-800 dark:text-sky-300 flex items-center gap-1.5">
                <History className="h-4 w-4" /> Sacred History &amp; Temple Architecture
              </h3>
              <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">{selectedTemple.fullStory}</p>
            </div>

            <div className="rounded-2xl border border-amber-400/30 bg-amber-500/10 p-4 space-y-1.5">
              <h3 className="text-sm font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                <UserCheck className="h-4 w-4" /> Great Saint: {selectedTemple.saintName}
              </h3>
              <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">{selectedTemple.saintStory}</p>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <Button
                onClick={() => {
                  const t = selectedTemple;
                  setSelectedTemple(null);
                  askAiTempleHistory(t.name, `${t.city}, ${t.state}`);
                }}
              >
                <Sparkles className="h-4 w-4" /> Ask AI for Deeper Lore &amp; Darshan Tips
              </Button>
              <Button
                variant="secondary"
                onClick={() => {
                  const t = selectedTemple;
                  setSelectedTemple(null);
                  openInMap(t.name, t.lat, t.lon, `${t.city}, ${t.state}`);
                }}
              >
                <Compass className="h-4 w-4" /> Locate on Map
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: DYNAMIC AI TEMPLE & SAINT HISTORY (FOR ANY TEMPLE IN INDIA) */}
      {aiTitle && (
        <div
          className="fixed inset-0 z-[1500] flex items-center justify-center bg-black/75 p-3 sm:p-6 backdrop-blur-sm"
          onClick={() => setAiTitle(null)}
        >
          <div
            className="max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-sky-400/30 bg-slate-950 p-5 sm:p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-amber-800 dark:text-amber-300">All-India Temple &amp; Saint Guide</p>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">{aiTitle}</h2>
              </div>
              <button
                type="button"
                onClick={() => setAiTitle(null)}
                className="rounded-full bg-black/[0.06] dark:bg-white/10 p-2 text-slate-700 dark:text-slate-300 hover:bg-white/20 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {aiLoading ? (
              <div className="flex flex-col items-center justify-center py-10 gap-3 text-sm text-slate-700 dark:text-slate-300">
                <Spinner />
                <p>Gathering sacred temple history, presiding deity &amp; saint stories...</p>
              </div>
            ) : (
              <div className="whitespace-pre-wrap text-sm text-slate-800 dark:text-slate-200 leading-relaxed rounded-2xl border border-black/10 dark:border-white/10 bg-white/[0.03] p-4">
                {aiStory}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}







