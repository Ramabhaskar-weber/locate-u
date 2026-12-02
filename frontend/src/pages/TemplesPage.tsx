import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bike,
  BookOpen,
  Bus,
  Car,
  Compass,
  ExternalLink,
  Flame,
  Landmark,
  LocateFixed,
  MapPin,
  Navigation,
  Plane,
  Search,
  Sparkles,
  TrainFront,
  Volume2,
} from 'lucide-react';
import { Badge, Button, Card, Input, Spinner } from '@/components/ui';
import { useGeolocation } from '@/hooks';
import { api } from '@/lib/api';
import { formatDistance, haversineKm } from '@/lib/geo';
import type { GeoPlace } from '@/lib/schemas';
import { useMap } from '@/stores/map';

interface TempleItem {
  id: string;
  name: string;
  city: string;
  state: string;
  deity: string;
  deityGroup: 'Vishnu' | 'Shiva' | 'Devi' | 'All';
  category: 'Jyotirlinga' | 'Divya Desam' | 'Shakti Peetha' | 'Char Dham' | 'Iconic Heritage';
  lat: number;
  lon: number;
  image: string;
  bestTime: string;
  highlights: string;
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
      { name: 'Jagannath Temple', city: 'Puri, Odisha', lat: 19.8049, lon: 85.8179 },
      { name: 'Badrinath Temple', city: 'Uttarakhand', lat: 30.7433, lon: 79.4938 },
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
    id: 'tirumala',
    name: 'Sri Venkateswara Temple (Tirumala)',
    city: 'Tirupati',
    state: 'Andhra Pradesh',
    deity: 'Lord Venkateswara (Balaji)',
    deityGroup: 'Vishnu',
    category: 'Divya Desam',
    lat: 13.6833,
    lon: 79.3472,
    image: 'https://upload.wikimedia.org/wikipedia/commons/4/4e/Tirumala_090615.jpg?utm_source=en.wikipedia.org&utm_campaign=index&utm_content=original',
    bestTime: 'Sep – Mar · 24/7 Sarva & Special Darshan',
    highlights: 'World’s most visited Hindu hill shrine atop Seshachalam Hills.',
    hasDirectAirport: true,
    airportName: 'Tirupati International Airport',
    airportCode: 'TIR',
    airportCity: 'Tirupati',
    airportDistanceKm: 39,
  },
  {
    id: 'arunachalam',
    name: 'Arunachaleswarar Temple (Annamalaiyar)',
    city: 'Tiruvannamalai',
    state: 'Tamil Nadu',
    deity: 'Lord Shiva (Agni Lingam)',
    deityGroup: 'Shiva',
    category: 'Iconic Heritage',
    lat: 12.2319,
    lon: 79.0677,
    image: 'https://www.tamilnadutourism.com/uploads/attractions/banners/bd546c5c-204a-4b5a-8287-9da6b45b5679.webp',
    bestTime: 'Nov – Feb · Girivalam on Full Moon',
    highlights: 'Pancha Bhoota Stalam representing Fire at the foot of Arunachala Hill.',
    hasDirectAirport: false,
    airportName: 'Chennai Intl Airport',
    airportCode: 'MAA',
    airportCity: 'Chennai',
    airportDistanceKm: 165,
  },
  {
    id: 'meenakshi',
    name: 'Meenakshi Amman Temple',
    city: 'Madurai',
    state: 'Tamil Nadu',
    deity: 'Goddess Meenakshi & Sundareswarar',
    deityGroup: 'Devi',
    category: 'Shakti Peetha',
    lat: 9.9195,
    lon: 78.1193,
    image: 'https://i.natgeofe.com/n/b9e9b8d1-fa08-4b90-96bb-310cace03847/meenakshi-amman-temple-india.jpg',
    bestTime: 'Oct – Mar · 5:00 AM – 12:30 PM, 4:00 PM – 9:30 PM',
    highlights: 'Towering sculpted Dravidian gopurams and the Hall of Thousand Pillars.',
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
    category: 'Char Dham',
    lat: 30.7352,
    lon: 79.0669,
    image: 'https://badrinath-kedarnath.gov.in/Assets/image/k3.jpg',
    bestTime: 'May – Jun & Sep – Oct (Closed in Winter)',
    highlights: 'Highest Jyotirlinga (3,583 m) in the Garhwal Himalayas near Mandakini River.',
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
    category: 'Iconic Heritage',
    lat: 17.2825,
    lon: 82.4006,
    image: 'https://utsav.gov.in/public/uploads/event_picture_image/event_2062/17160253231021081410.png',
    bestTime: 'Oct – Mar · 5:30 AM – 9:00 PM',
    highlights: 'Famous Ratnagiri Hill temple overlooking the Pampa River.',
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
    category: 'Shakti Peetha',
    lat: 16.5153,
    lon: 80.6061,
    image: 'https://upload.wikimedia.org/wikipedia/commons/b/ba/Kanakadurga_Temple_gopuram.jpg?utm_source=en.wikipedia.org&utm_campaign=index&utm_content=original',
    bestTime: 'Oct (Dasara) & Nov – Feb · 4:00 AM – 10:00 PM',
    highlights: 'Sacred hill shrine beside the Krishna River and Prakasam Barrage.',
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
    category: 'Iconic Heritage',
    lat: 17.7664,
    lon: 83.2504,
    image: 'https://upload.wikimedia.org/wikipedia/commons/1/18/Simhachalam_temple_from_a_hilltop.jpg?utm_source=en.wikipedia.org&utm_campaign=index&utm_content=original',
    bestTime: 'Oct – Mar · Chandanotsavam (Apr/May)',
    highlights: '11th-century Kalinga-style hilltop shrine covered in sandalwood paste.',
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
    category: 'Jyotirlinga',
    lat: 16.0736,
    lon: 78.8685,
    image: 'https://static.toiimg.com/thumb/46918850/POI-2-Srisilam-Mallikarjunam_ed.jpg?width=1200&height=900',
    bestTime: 'Oct – Mar · Maha Shivaratri',
    highlights: 'Rare shrine uniting both a Jyotirlinga and a Maha Shakti Peetha.',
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
    category: 'Iconic Heritage',
    lat: 16.7915,
    lon: 82.0637,
    image: 'https://upload.wikimedia.org/wikipedia/commons/7/7a/Draksharama_temple%2C_Draksharamam.jpg?utm_source=en.wikipedia.org&utm_campaign=index&utm_content=original',
    bestTime: 'Oct – Mar · 6:00 AM – 8:00 PM',
    highlights: 'One of the 5 sacred Pancharama Kshetras with a 14-ft Spatika Lingam.',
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
    category: 'Jyotirlinga',
    lat: 25.3109,
    lon: 83.0107,
    image: 'https://upload.wikimedia.org/wikipedia/commons/f/ff/Kashi_Vishwanath.jpg?utm_source=en.wikipedia.org&utm_campaign=index&utm_content=original',
    bestTime: 'Oct – Mar · Ganga Aarti & Mangala Aarti',
    highlights: 'Golden-spired Jyotirlinga along the sacred ghats of the Ganga.',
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
    category: 'Iconic Heritage',
    lat: 10.7828,
    lon: 79.1318,
    image: 'https://cdn.britannica.com/66/250066-050-B34A9532/Brihadishvara-Temple-Thanjavur-Tamil-Nadu-India.jpg',
    bestTime: 'Nov – Feb · 6:00 AM – 8:30 PM',
    highlights: 'UNESCO World Heritage Chola granite marvel with a 216-ft Vimana.',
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
    category: 'Char Dham',
    lat: 19.8049,
    lon: 85.8179,
    image: 'https://upload.wikimedia.org/wikipedia/commons/b/b7/Shri_Jagannath_temple.jpg?utm_source=en.wikipedia.org&utm_campaign=index&utm_content=original',
    bestTime: 'Oct – Feb · Rath Yatra (Jun/Jul)',
    highlights: 'Eastern Char Dham famed for Mahaprasad and the annual Rath Yatra.',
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
    category: 'Jyotirlinga',
    lat: 20.888,
    lon: 70.4012,
    image: 'https://upload.wikimedia.org/wikipedia/commons/1/10/Somanath_mandir_%28cropped%29.jpg?utm_source=en.wikipedia.org&utm_campaign=index&utm_content=original',
    bestTime: 'Oct – Mar · Evening Light & Sound Show',
    highlights: 'First of the 12 Adi Jyotirlingas overlooking the Arabian Sea.',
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
    category: 'Char Dham',
    lat: 9.2881,
    lon: 79.3174,
    image: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/8/84/Ramanathaswamy_temple7.JPG/960px-Ramanathaswamy_temple7.JPG?utm_source=en.wikipedia.org&utm_campaign=index&utm_content=thumbnail',
    bestTime: 'Oct – Apr · 22 Sacred Theertham Wells',
    highlights: 'Longest pillared temple corridor in the world & Southern Char Dham.',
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
    category: 'Iconic Heritage',
    lat: 31.62,
    lon: 74.8765,
    image: 'https://upload.wikimedia.org/wikipedia/commons/9/94/The_Golden_Temple_of_Amrithsar_7.jpg?utm_source=en.wikipedia.org&utm_campaign=index&utm_content=original',
    bestTime: 'Oct – Mar · Open 24 Hours',
    highlights: 'Holiest Sikh shrine surrounded by the Amrit Sarovar & free Langar.',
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
    category: 'Shakti Peetha',
    lat: 33.0308,
    lon: 74.949,
    image: 'https://substackcdn.com/image/fetch/$s_!nMlI!,f_auto,q_auto:good,fl_progressive:steep/https%3A%2F%2Fsubstack-post-media.s3.amazonaws.com%2Fpublic%2Fimages%2F8b7931c1-b550-44b2-935e-80be13f08f29_826x508.jpeg',
    bestTime: 'Mar – Oct · Navaratri Yatra',
    highlights: 'Sacred Trikuta Hills cave shrine reached via a 12 km yatra from Katra.',
    hasDirectAirport: false,
    airportName: 'Jammu Airport',
    airportCode: 'IXJ',
    airportCity: 'Jammu',
    airportDistanceKm: 50,
  },
];

const CATEGORIES = [
  'All',
  'Nearby (<120 km)',
  'Long-Distance',
  'Jyotirlinga',
  'Divya Desam',
  'Shakti Peetha',
  'Char Dham',
  'Iconic Heritage',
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
      if (
        category !== 'All' &&
        category !== 'Nearby (<120 km)' &&
        category !== 'Long-Distance' &&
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
        t.deityGroup.toLowerCase().includes(q)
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

  function speakMantra(text: string) {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'en-IN';
    u.rate = 0.85;
    window.speechSynthesis.speak(u);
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
      <Card key={t.id} className="overflow-hidden border border-white/10 bg-white/[0.03] p-0 flex flex-col">
        <div className="relative h-48 w-full overflow-hidden bg-slate-900">
          <img
            src={t.image}
            alt={t.name}
            loading="lazy"
            className="h-full w-full object-cover transition duration-500 hover:scale-105"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/25 to-transparent" />
          <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
            <Badge className="bg-amber-500/90 text-slate-950 font-semibold border-0">{t.category}</Badge>
            {t.distanceKm !== null && (
              <Badge className={isShort ? 'bg-emerald-500/90 text-slate-950 font-semibold border-0' : 'bg-sky-500/90 text-slate-950 font-semibold border-0'}>
                {formatDistance(t.distanceKm)} away
              </Badge>
            )}
          </div>
          <div className="absolute bottom-3 left-3 right-3">
            <h3 className="text-base font-bold text-white leading-snug">{t.name}</h3>
            <p className="text-xs text-slate-200 flex items-center gap-1 mt-0.5">
              <MapPin className="h-3.5 w-3.5 text-amber-400 shrink-0" />
              {t.city}, {t.state}
            </p>
          </div>
        </div>

        <div className="flex flex-1 flex-col gap-3 p-4">
          <div className="space-y-1 text-xs text-slate-300">
            <p><span className="text-amber-300 font-medium">Deity:</span> {t.deity}</p>
            <p><span className="text-sky-300 font-medium">Darshan / Best Time:</span> {t.bestTime}</p>
            <p className="text-slate-400 leading-relaxed">{t.highlights}</p>
          </div>

          {isShort ? (
            <div className="mt-auto rounded-2xl border border-emerald-400/20 bg-emerald-500/10 p-3 space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
                Short-Distance Ride Options ({formatDistance(t.distanceKm!)})
              </p>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => openLocalRide('bike', t.name, t.lat, t.lon)}
                  className="flex items-center justify-center gap-1.5 rounded-xl bg-white/10 px-2 py-2 text-xs font-medium text-white hover:bg-emerald-500/30 transition"
                >
                  <Bike className="h-3.5 w-3.5 text-emerald-300" /> Bike
                </button>
                <button
                  type="button"
                  onClick={() => openLocalRide('auto', t.name, t.lat, t.lon)}
                  className="flex items-center justify-center gap-1.5 rounded-xl bg-white/10 px-2 py-2 text-xs font-medium text-white hover:bg-emerald-500/30 transition"
                >
                  <Navigation className="h-3.5 w-3.5 text-amber-300" /> Auto
                </button>
                <button
                  type="button"
                  onClick={() => openLocalRide('car', t.name, t.lat, t.lon)}
                  className="flex items-center justify-center gap-1.5 rounded-xl bg-white/10 px-2 py-2 text-xs font-medium text-white hover:bg-emerald-500/30 transition"
                >
                  <Car className="h-3.5 w-3.5 text-sky-300" /> Car
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-auto rounded-2xl border border-sky-400/20 bg-sky-500/10 p-3 space-y-2.5">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-300">
                  Long-Distance Travel {t.distanceKm !== null ? `(${formatDistance(t.distanceKm)})` : ''}
                </p>
                <p className="text-[11px] text-slate-300 mt-0.5">
                  {t.hasDirectAirport ? (
                    <>Direct Airport: <span className="text-emerald-300 font-semibold">{t.airportName} ({t.airportCode})</span> · {t.airportDistanceKm} km</>
                  ) : (
                    <>No Direct Flight · Nearest Airport: <span className="text-amber-300 font-semibold">{t.airportName} ({t.airportCode})</span> · ~{t.airportDistanceKm} km from temple</>
                  )}
                </p>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <a
                  href={trainSearchUrl(t.city)}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-center gap-1.5 rounded-xl bg-white/10 px-2 py-2 text-xs font-medium text-white hover:bg-sky-500/30 transition"
                >
                  <TrainFront className="h-3.5 w-3.5 text-sky-300" /> Trains
                </a>
                <a
                  href={busSearchUrl(t.city)}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-center gap-1.5 rounded-xl bg-white/10 px-2 py-2 text-xs font-medium text-white hover:bg-sky-500/30 transition"
                >
                  <Bus className="h-3.5 w-3.5 text-amber-300" /> Bus
                </a>
                <a
                  href={flightSearchUrl(t.airportCity, t.airportCode)}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-center gap-1.5 rounded-xl bg-white/10 px-2 py-2 text-xs font-medium text-white hover:bg-sky-500/30 transition"
                >
                  <Plane className="h-3.5 w-3.5 text-emerald-300" /> {t.hasDirectAirport ? 'Flights' : `Fly ${t.airportCode}`}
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
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 text-xs font-medium text-slate-200 hover:bg-white/10 transition"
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
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/30 bg-amber-500/15 px-3 py-1 text-xs font-semibold text-amber-200">
              <Landmark className="h-3.5 w-3.5" /> Sanatana Dharma · Sacred India Guide
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
              Temples of India &amp; Hindu Heritage
            </h1>
            <p className="text-sm text-slate-300 max-w-2xl">
              Discover India’s sacred temples, Supreme Hindu Deities, mantras, 12 Jyotirlingas, and exact travel routes from where you are standing.
            </p>
          </div>

          <div className="rounded-2xl border border-white/10 bg-slate-950/60 p-3.5 w-full lg:w-auto lg:min-w-[260px] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-sky-300 flex items-center gap-1.5">
                <LocateFixed className="h-3.5 w-3.5" />
                {user ? 'Your Live Location' : geoStatus === 'locating' ? 'Detecting Live GPS...' : 'GPS Not Detected'}
              </span>
              <Button size="sm" variant="secondary" onClick={() => locate()} disabled={geoStatus === 'locating'}>
                {geoStatus === 'locating' ? 'Locating...' : 'Refresh GPS'}
              </Button>
            </div>
            <p className="text-xs text-slate-300 line-clamp-2">
              {user
                ? standingAddress || `${user.lat.toFixed(4)}, ${user.lon.toFixed(4)}`
                : geoError || 'Tap Refresh GPS to sort temples by distance from you.'}
            </p>
          </div>
        </div>

        {/* Mode Switcher: Temples | Hindu Gods | Dharma & Jyotirlingas */}
        <div className="mt-5 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('temples')}
            className={`inline-flex items-center gap-2 rounded-2xl px-4 py-2 text-xs sm:text-sm font-semibold transition ${
              activeTab === 'temples' ? 'bg-amber-400 text-slate-950' : 'bg-white/10 text-slate-200 hover:bg-white/15'
            }`}
          >
            <Landmark className="h-4 w-4" /> Sacred Temples &amp; Routes
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('gods')}
            className={`inline-flex items-center gap-2 rounded-2xl px-4 py-2 text-xs sm:text-sm font-semibold transition ${
              activeTab === 'gods' ? 'bg-amber-400 text-slate-950' : 'bg-white/10 text-slate-200 hover:bg-white/15'
            }`}
          >
            <Flame className="h-4 w-4" /> Hindu Gods &amp; Mantras
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('dharma')}
            className={`inline-flex items-center gap-2 rounded-2xl px-4 py-2 text-xs sm:text-sm font-semibold transition ${
              activeTab === 'dharma' ? 'bg-amber-400 text-slate-950' : 'bg-white/10 text-slate-200 hover:bg-white/15'
            }`}
          >
            <BookOpen className="h-4 w-4" /> 12 Jyotirlingas &amp; Yatra Guide
          </button>
        </div>

        {/* Search Bar */}
        <div className="mt-4 flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') searchAnyTempleInIndia();
              }}
              placeholder="Search any temple, deity (Shiva, Rama, Durga), or city in India..."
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
                    : 'bg-white/5 text-slate-300 hover:bg-white/10 border border-white/10'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {(liveResults.length > 0 || liveMsg) && (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-white flex items-center gap-2">
                  <Search className="h-4 w-4 text-amber-300" /> Live All-India Temple Results
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setLiveResults([]);
                    setLiveMsg(null);
                  }}
                  className="text-xs text-slate-400 hover:text-white"
                >
                  Clear results
                </button>
              </div>
              {liveMsg && <p className="text-sm text-amber-200">{liveMsg}</p>}
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {liveResults.map((p, idx) => {
                  const dist = user ? haversineKm({ lat: user.lat, lon: user.lon }, { lat: p.lat, lon: p.lon }) : null;
                  const isShort = dist !== null && dist < SHORT_DISTANCE_KM;
                  return (
                    <Card key={`${p.id ?? idx}-${p.lat}`} className="border border-white/10 bg-white/[0.04] p-4 space-y-3">
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="font-semibold text-white text-sm line-clamp-1">{p.name}</h3>
                          {dist !== null && (
                            <Badge className={isShort ? 'bg-emerald-500/20 text-emerald-300' : 'bg-sky-500/20 text-sky-300'}>
                              {formatDistance(dist)}
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-slate-400 line-clamp-2 mt-1">{p.display_name}</p>
                      </div>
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
                              className="inline-flex h-8 items-center gap-1 rounded-xl bg-white/10 px-2.5 text-xs text-white hover:bg-sky-500/30"
                            >
                              <TrainFront className="h-3.5 w-3.5" /> Trains
                            </a>
                            <a
                              href={busSearchUrl(p.name)}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex h-8 items-center gap-1 rounded-xl bg-white/10 px-2.5 text-xs text-white hover:bg-sky-500/30"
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
                  <h2 className="text-xl font-bold text-white flex items-center gap-2">
                    <Bike className="h-5 w-5 text-emerald-400" /> Nearby &amp; Short-Distance Temples (&lt; {SHORT_DISTANCE_KM} km)
                  </h2>
                  <p className="text-xs text-slate-400">Quick Bike, Auto &amp; Car ride options from your current location</p>
                </div>
                <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-400/30">
                  {nearbyTemples.length} nearby
                </Badge>
              </div>
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{nearbyTemples.map(renderTempleCard)}</div>
            </section>
          )}

          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-xl font-bold text-white flex items-center gap-2">
                  <Plane className="h-5 w-5 text-sky-400" />
                  {user ? `Long-Distance Sacred Temples (≥ ${SHORT_DISTANCE_KM} km)` : 'Most Visited & Famous Temples Across India'}
                </h2>
                <p className="text-xs text-slate-400">
                  Trains, Bus &amp; Direct Flights — plus Nearest Airport info when a temple town has no airport
                </p>
              </div>
              <Badge className="bg-sky-500/20 text-sky-300 border-sky-400/30">
                {longDistanceTemples.length} temples
              </Badge>
            </div>
            {filtered.length === 0 ? (
              <Card className="p-8 text-center text-sm text-slate-400">
                No temples matched your filter. Try clearing the search or tap <strong>Search Any Temple in India</strong> above.
              </Card>
            ) : (
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{longDistanceTemples.map(renderTempleCard)}</div>
            )}
          </section>
        </>
      )}

      {/* TAB 2: HINDU GODS, AVATARS & MANTRAS */}
      {activeTab === 'gods' && (
        <section className="grid gap-5 md:grid-cols-2">
          {DEITY_GUIDES.map((g) => (
            <Card key={g.id} className="border border-amber-400/20 bg-white/[0.03] p-5 space-y-3.5">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-amber-300">{g.title}</p>
                <h2 className="text-lg font-bold text-white mt-0.5">{g.name}</h2>
              </div>

              <div className="rounded-2xl border border-amber-400/25 bg-amber-500/10 p-3 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-bold text-amber-200">“{g.mantra}”</p>
                  <button
                    type="button"
                    onClick={() => speakMantra(g.mantra)}
                    className="inline-flex items-center gap-1 rounded-xl bg-amber-400/20 px-2.5 py-1 text-xs font-semibold text-amber-200 hover:bg-amber-400/30 transition"
                  >
                    <Volume2 className="h-3.5 w-3.5" /> Listen
                  </button>
                </div>
                <p className="text-xs text-slate-300">{g.meaning}</p>
              </div>

              <p className="text-xs text-slate-300">
                <span className="text-sky-300 font-semibold">Sacred Symbols:</span> {g.symbols}
              </p>

              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-slate-200">Major Shrines Across India:</p>
                <div className="flex flex-wrap gap-2">
                  {g.famousShrines.map((s) => (
                    <button
                      key={s.name}
                      type="button"
                      onClick={() => openInMap(s.name, s.lat, s.lon, s.city)}
                      className="inline-flex items-center gap-1 rounded-xl border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs text-slate-200 hover:bg-white/10 transition"
                    >
                      <MapPin className="h-3 w-3 text-amber-400" /> {s.name} ({s.city})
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
          ))}
        </section>
      )}

      {/* TAB 3: 12 JYOTIRLINGAS & YATRA ESSENTIALS */}
      {activeTab === 'dharma' && (
        <div className="space-y-6">
          <Card className="border border-amber-400/20 bg-white/[0.03] p-5 space-y-4">
            <div>
              <h2 className="text-xl font-bold text-white">Dwadasha Jyotirlingas (12 Sacred Pillars of Light)</h2>
              <p className="text-xs text-slate-400 mt-1">
                Tap any Jyotirlinga to locate it directly on the Locate U map or plan your route.
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {JYOTIRLINGAS.map((j, i) => {
                const dist = user ? haversineKm({ lat: user.lat, lon: user.lon }, { lat: j.lat, lon: j.lon }) : null;
                return (
                  <div
                    key={j.name}
                    className="flex items-center justify-between gap-2 rounded-2xl border border-white/10 bg-slate-950/50 p-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-white truncate">
                        {i + 1}. {j.name}
                      </p>
                      <p className="text-xs text-slate-400 truncate">{j.place}</p>
                      {dist !== null && <p className="text-[11px] text-sky-300 mt-0.5">{formatDistance(dist)} away</p>}
                    </div>
                    <Button size="sm" variant="secondary" onClick={() => openInMap(`${j.name} Jyotirlinga`, j.lat, j.lon, j.place)}>
                      <Compass className="h-3.5 w-3.5" /> Map
                    </Button>
                  </div>
                );
              })}
            </div>
          </Card>

          <div className="grid gap-5 md:grid-cols-2">
            <Card className="border border-white/10 bg-white/[0.03] p-5 space-y-2.5">
              <h3 className="text-base font-bold text-amber-300">Temple Etiquette &amp; Yatra Tips</h3>
              <ul className="space-y-1.5 text-xs text-slate-300 list-disc pl-4">
                <li>Wear modest traditional attire (dhoti/kurta or saree/salwar) — mandatory for inner darshan at Tirumala, Rameswaram, and Kerala temples.</li>
                <li>Remove footwear at the designated shoe stand before entering the temple prakaram.</li>
                <li>Perform <strong>Pradakshina</strong> (circumambulation) clockwise around the sanctum sanctorum.</li>
                <li>Book official darshan slots in advance on TTD (<code className="text-amber-200">ttdevasthanams.ap.gov.in</code>) or Shrine Board portals to skip long queues.</li>
              </ul>
            </Card>

            <Card className="border border-white/10 bg-white/[0.03] p-5 space-y-2.5">
              <h3 className="text-base font-bold text-sky-300">Major Sacred Circuits of India</h3>
              <ul className="space-y-1.5 text-xs text-slate-300 list-disc pl-4">
                <li><strong>Char Dham (All-India):</strong> Badrinath (North), Jagannath Puri (East), Rameswaram (South), Dwarka (West).</li>
                <li><strong>Chota Char Dham (Uttarakhand):</strong> Yamunotri, Gangotri, Kedarnath, Badrinath.</li>
                <li><strong>Pancha Bhoota Stalams (5 Elements):</strong> Kanchipuram (Earth), Thiruvanaikaval (Water), Tiruvannamalai (Fire), Kalahasti (Air), Chidambaram (Space).</li>
                <li><strong>Pancharama Kshetras (AP):</strong> Amaravati, Bhimavaram, Palakollu, Draksharamam, Samarlakota.</li>
              </ul>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
