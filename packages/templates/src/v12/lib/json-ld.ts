import {
  type AnySiteConfig,
  type Family,
  type OpeningHours,
  weekDays,
} from "@brotasites/schema/v1.3";
import { facebookHref, instagramHref } from "./links";

// The business as structured data (E63): one source for 1.2 and 1.3 sites. Only facts the
// client gave and the page shows; never a rating, a review or a price range.

const dayNames = {
  mon: "Monday",
  tue: "Tuesday",
  wed: "Wednesday",
  thu: "Thursday",
  fri: "Friday",
  sat: "Saturday",
  sun: "Sunday",
} as const;

/** The type of every category of a family, when one fits them all. */
const familyTypes: Partial<Record<Family, string>> = {
  food: "FoodEstablishment",
  beauty: "HealthAndBeautyBusiness",
  automotive: "AutomotiveBusiness",
  retail: "Store",
};

/** Categories with a schema.org type of their own (subtypes of LocalBusiness only). */
export const categoryTypes: Record<string, string> = {
  padaria: "Bakery",
  confeitaria: "Bakery",
  "bolos-caseiros": "Bakery",
  "paes-artesanais": "Bakery",
  cafeteria: "CafeOrCoffeeShop",
  "acai-sorveteria": "IceCreamShop",
  "sorveteria-artesanal": "IceCreamShop",
  lanchonete: "FastFoodRestaurant",
  "hot-dog": "FastFoodRestaurant",
  pizzaria: "Restaurant",
  restaurante: "Restaurant",
  churrascaria: "Restaurant",
  japones: "Restaurant",
  "comida-mineira": "Restaurant",
  "comida-italiana": "Restaurant",
  "bar-petiscos": "BarOrPub",
  "distribuidora-bebidas": "LiquorStore",
  "hortifruti-acougue": "GroceryStore",
  acougue: "GroceryStore",
  emporio: "GroceryStore",
  "produtos-naturais": "GroceryStore",
  temperos: "GroceryStore",
  "salao-beleza": "BeautySalon",
  "studio-beleza": "BeautySalon",
  barbearia: "HairSalon",
  "barbearia-classica": "HairSalon",
  "salao-masculino": "HairSalon",
  "cabelo-cacheado": "HairSalon",
  manicure: "NailSalon",
  "design-unhas": "NailSalon",
  "massagem-spa": "DaySpa",
  "tatuagem-piercing": "TattooParlor",
  dentista: "Dentist",
  "protese-dentaria": "LocalBusiness",
  fisioterapia: "Physiotherapy",
  "clinica-medica": "MedicalClinic",
  "oficina-mecanica": "AutoRepair",
  "auto-eletrica": "AutoRepair",
  "mecanica-rapida": "AutoRepair",
  "oficina-diesel": "AutoRepair",
  "funilaria-pintura": "AutoBodyShop",
  "martelinho-polimento": "AutoBodyShop",
  "lava-jato": "AutoWash",
  autopecas: "AutoPartsStore",
  "oficina-moto": "MotorcycleRepair",
  borracharia: "TireShop",
  "loja-carros": "AutoDealer",
  "aluguel-carros": "AutoRental",
  autoescola: "LocalBusiness",
  bicicletaria: "BikeStore",
  estacionamento: "LocalBusiness",
  motoboy: "LocalBusiness",
  "despachante-veicular": "LocalBusiness",
  eletricista: "Electrician",
  encanador: "Plumber",
  desentupidora: "Plumber",
  "pintor-reformas": "HousePainter",
  "ar-condicionado": "HVACBusiness",
  telhados: "RoofingContractor",
  chaveiro: "Locksmith",
  "mudancas-fretes": "MovingCompany",
  marcenaria: "HomeAndConstructionBusiness",
  "serralheria-vidracaria": "HomeAndConstructionBusiness",
  "gesso-drywall": "HomeAndConstructionBusiness",
  "pisos-revestimentos": "HomeAndConstructionBusiness",
  "energia-solar": "HomeAndConstructionBusiness",
  lavanderia: "DryCleaningOrLaundry",
  floricultura: "Florist",
  papelaria: "OfficeEquipmentStore",
  roupas: "ClothingStore",
  "moda-infantil": "ClothingStore",
  "moda-fitness": "ClothingStore",
  "moda-plus-size": "ClothingStore",
  calcados: "ShoeStore",
  joalheria: "JewelryStore",
  "livraria-sebo": "BookStore",
  adega: "LiquorStore",
  "moveis-decoracao": "FurnitureStore",
  "material-construcao": "HardwareStore",
  ferragens: "HardwareStore",
  celulares: "MobilePhoneStore",
  eletronicos: "ElectronicsStore",
  "loja-esportes": "SportingGoodsStore",
  brinquedos: "ToyStore",
  mercadinho: "GroceryStore",
  academia: "ExerciseGym",
  crossfit: "ExerciseGym",
  creche: "ChildCare",
  contador: "AccountingService",
  "contabilidade-mei": "AccountingService",
  advogado: "Attorney",
  "advocacia-trabalhista": "Attorney",
  "advocacia-familia": "Attorney",
  "advocacia-previdenciaria": "Attorney",
  "corretor-imoveis": "RealEstateAgent",
  "corretor-seguros": "InsuranceAgency",
  "agencia-viagens": "TravelAgency",
  camping: "Campground",
  "pet-shop": "PetStore",
};

/** The most specific type that is surely true; "LocalBusiness" in doubt. */
export function businessType(family: Family, category: string): string {
  return categoryTypes[category] ?? familyTypes[family] ?? "LocalBusiness";
}

/** 10 or 11 digits are area code and number; 12 or 13 already start with 55. */
const international = (digits: string) => (digits.length > 11 ? `+${digits}` : `+55${digits}`);

function hoursSpecification(hours: OpeningHours) {
  const entry = (days: readonly (keyof typeof dayNames)[], opens: string, closes: string) => ({
    "@type": "OpeningHoursSpecification",
    dayOfWeek: days.map((day) => dayNames[day]),
    opens,
    closes,
  });
  if (hours.mode === "always") return [entry(weekDays, "00:00", "23:59")];
  if (hours.mode === "byAppointment") return undefined;
  return hours.rules.flatMap((rule) =>
    rule.intervals.map(({ open, close }) => entry(rule.days, open, close)),
  );
}

export function localBusinessJsonLd({ business }: AnySiteConfig, url: string, image?: string) {
  const { address, contact, social } = business;
  const phone = contact.phone ?? contact.whatsapp;
  const sameAs = [
    social.instagram && instagramHref(social.instagram),
    social.facebook && facebookHref(social.facebook),
  ].filter(Boolean);
  return {
    "@context": "https://schema.org",
    // The client's own name for the trade means the catalog's category is only the nearest one.
    "@type": businessType(business.family, business.categoryLabel ? "" : business.category),
    name: business.name,
    description: business.description || undefined,
    url: `${url}/`,
    image,
    telephone: phone ? international(phone) : undefined,
    email: contact.email,
    foundingDate: business.foundedYear ? String(business.foundedYear) : undefined,
    openingHoursSpecification: hoursSpecification(business.openingHours),
    address: {
      "@type": "PostalAddress",
      ...(address.hasFixedAddress && {
        streetAddress: [address.street, address.number].filter(Boolean).join(", "),
        postalCode: address.zip,
      }),
      addressLocality: address.city,
      addressRegion: address.state,
      addressCountry: "BR",
    },
    areaServed: address.hasFixedAddress ? undefined : business.serviceArea,
    sameAs: sameAs.length ? sameAs : undefined,
  };
}
