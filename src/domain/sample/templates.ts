import type { BusinessType, Locale } from '../types';

export interface StaffTemplate {
  name: string;
  title: string;
  /** Positions in `services` of what this person does. */
  does: number[];
}

export interface ServiceTemplate {
  name: string;
  minutes: number;
  /** In whole currency units. */
  price: number;
  /** How often it is asked for, compared with the others. */
  weight: number;
}

export interface Template {
  name: string;
  staff: StaffTemplate[];
  services: ServiceTemplate[];
  /** Usual days between two visits of a regular. */
  cadence: [number, number];
  open: number;
  close: number;
  /** What the front desk writes down about a client. */
  notes: string[];
  expenses: { concept: string; amount: [number, number] }[];
}

const salon = { open: 9, close: 19, cadence: [21, 42] as [number, number] };
const clinic = { open: 8, close: 18, cadence: [14, 35] as [number, number] };
const workshop = { open: 8, close: 18, cadence: [35, 90] as [number, number] };
const pets = { open: 9, close: 19, cadence: [25, 50] as [number, number] };

export const TEMPLATES: Record<Locale, Record<BusinessType, Template>> = {
  es: {
    salon: {
      ...salon,
      name: 'Estudio Brisa',
      staff: [
        { name: 'Sofía', title: 'Colorista', does: [0, 2, 3, 4] },
        { name: 'Martín', title: 'Barbero', does: [0, 1] },
        { name: 'Carla', title: 'Estilista', does: [0, 2, 4] },
        { name: 'Lucía', title: 'Uñas y cejas', does: [5, 6] },
      ],
      services: [
        { name: 'Corte', minutes: 30, price: 18, weight: 6 },
        { name: 'Corte y barba', minutes: 45, price: 24, weight: 5 },
        { name: 'Color completo', minutes: 90, price: 58, weight: 3 },
        { name: 'Mechas', minutes: 120, price: 85, weight: 2 },
        { name: 'Peinado', minutes: 45, price: 22, weight: 2 },
        { name: 'Manicura', minutes: 45, price: 20, weight: 5 },
        { name: 'Cejas', minutes: 30, price: 12, weight: 3 },
      ],
      notes: [
        'Color 6.34, sin amoníaco.',
        'Prefiere venir temprano.',
        'Trae foto de referencia.',
        'Le gusta el flequillo largo.',
        'Cuero cabelludo sensible.',
        'Viene con su hija.',
      ],
      expenses: [
        { concept: 'Tinturas y oxidante', amount: [60, 180] },
        { concept: 'Toallas y lavandería', amount: [20, 45] },
        { concept: 'Café y agua', amount: [8, 20] },
        { concept: 'Arreglo del secador', amount: [25, 60] },
      ],
    },
    clinic: {
      ...clinic,
      name: 'Centro Alameda',
      staff: [
        { name: 'Dra. Ríos', title: 'Clínica médica', does: [0, 1] },
        { name: 'Lic. Medina', title: 'Fisioterapia', does: [2, 3] },
        { name: 'Lic. Soto', title: 'Nutrición', does: [4, 5] },
        { name: 'Dr. Vidal', title: 'Odontología', does: [6, 7] },
      ],
      services: [
        { name: 'Primera consulta', minutes: 45, price: 40, weight: 3 },
        { name: 'Consulta de control', minutes: 30, price: 28, weight: 6 },
        { name: 'Sesión de fisioterapia', minutes: 45, price: 30, weight: 7 },
        { name: 'Evaluación postural', minutes: 60, price: 38, weight: 2 },
        { name: 'Plan de alimentación', minutes: 60, price: 42, weight: 3 },
        { name: 'Control de nutrición', minutes: 30, price: 25, weight: 5 },
        { name: 'Consulta dental', minutes: 30, price: 30, weight: 4 },
        { name: 'Limpieza dental', minutes: 45, price: 48, weight: 4 },
      ],
      notes: [
        'Trae estudios previos.',
        'Prefiere la última hora del día.',
        'Avisar el día anterior.',
        'Necesita factura a nombre de su empresa.',
        'Entra con acompañante.',
      ],
      expenses: [
        { concept: 'Material descartable', amount: [40, 120] },
        { concept: 'Limpieza del consultorio', amount: [30, 60] },
        { concept: 'Papelería', amount: [8, 25] },
        { concept: 'Laboratorio dental', amount: [50, 140] },
      ],
    },
    workshop: {
      ...workshop,
      name: 'Taller Los Andes',
      staff: [
        { name: 'Raúl', title: 'Mecánica general', does: [0, 1, 5] },
        { name: 'Diego', title: 'Frenos y suspensión', does: [0, 2] },
        { name: 'Nadia', title: 'Electricidad', does: [3, 5] },
        { name: 'Tomás', title: 'Neumáticos', does: [4, 0] },
      ],
      services: [
        { name: 'Cambio de aceite', minutes: 45, price: 45, weight: 7 },
        { name: 'Revisión general', minutes: 90, price: 70, weight: 3 },
        { name: 'Frenos', minutes: 120, price: 130, weight: 3 },
        { name: 'Diagnóstico electrónico', minutes: 60, price: 35, weight: 5 },
        { name: 'Alineación y balanceo', minutes: 60, price: 40, weight: 5 },
        { name: 'Cambio de batería', minutes: 30, price: 25, weight: 3 },
      ],
      notes: [
        'Ford Fiesta 2017, gris.',
        'Renault Kangoo 2019, reparto.',
        'Toyota Corolla 2014, 160.000 km.',
        'Volkswagen Gol 2012.',
        'Chevrolet Onix 2021, en garantía.',
        'Peugeot 208 2020, blanco.',
      ],
      expenses: [
        { concept: 'Repuestos', amount: [80, 260] },
        { concept: 'Aceite y filtros', amount: [60, 150] },
        { concept: 'Retiro de aceite usado', amount: [20, 40] },
        { concept: 'Herramientas', amount: [25, 90] },
      ],
    },
    pets: {
      ...pets,
      name: 'Veterinaria Huellas',
      staff: [
        { name: 'Dra. Navas', title: 'Veterinaria', does: [0, 1, 2] },
        { name: 'Dr. Peña', title: 'Veterinario', does: [0, 1, 3] },
        { name: 'Mica', title: 'Peluquería canina', does: [4, 5, 6] },
        { name: 'Bruno', title: 'Baño y cuidado', does: [5, 6] },
      ],
      services: [
        { name: 'Consulta', minutes: 30, price: 30, weight: 6 },
        { name: 'Vacunas', minutes: 30, price: 26, weight: 5 },
        { name: 'Ecografía', minutes: 45, price: 55, weight: 2 },
        { name: 'Limpieza dental', minutes: 60, price: 75, weight: 2 },
        { name: 'Baño y corte', minutes: 90, price: 38, weight: 5 },
        { name: 'Baño', minutes: 60, price: 24, weight: 5 },
        { name: 'Corte de uñas', minutes: 30, price: 10, weight: 3 },
      ],
      notes: [
        'Rocco, caniche.',
        'Mora, gata. Se pone nerviosa.',
        'Simón, labrador.',
        'Nala, mestiza adoptada.',
        'Toby, salchicha. Muerde el secador.',
        'Uma, siamesa.',
      ],
      expenses: [
        { concept: 'Vacunas', amount: [70, 200] },
        { concept: 'Champú y toallas', amount: [25, 60] },
        { concept: 'Material descartable', amount: [20, 70] },
        { concept: 'Retiro de residuos', amount: [15, 35] },
      ],
    },
  },
  en: {
    salon: {
      ...salon,
      name: 'Breeze Studio',
      staff: [
        { name: 'Sophie', title: 'Colorist', does: [0, 2, 3, 4] },
        { name: 'Marcus', title: 'Barber', does: [0, 1] },
        { name: 'Carla', title: 'Stylist', does: [0, 2, 4] },
        { name: 'Lucy', title: 'Nails and brows', does: [5, 6] },
      ],
      services: [
        { name: 'Haircut', minutes: 30, price: 28, weight: 6 },
        { name: 'Haircut and beard', minutes: 45, price: 38, weight: 5 },
        { name: 'Full color', minutes: 90, price: 95, weight: 3 },
        { name: 'Highlights', minutes: 120, price: 140, weight: 2 },
        { name: 'Blowout', minutes: 45, price: 35, weight: 2 },
        { name: 'Manicure', minutes: 45, price: 32, weight: 5 },
        { name: 'Brows', minutes: 30, price: 18, weight: 3 },
      ],
      notes: [
        'Color 6.34, ammonia free.',
        'Likes the first slot of the day.',
        'Brings a reference photo.',
        'Keeps the fringe long.',
        'Sensitive scalp.',
        'Comes with her daughter.',
      ],
      expenses: [
        { concept: 'Color and developer', amount: [80, 220] },
        { concept: 'Towels and laundry', amount: [25, 60] },
        { concept: 'Coffee and water', amount: [10, 25] },
        { concept: 'Dryer repair', amount: [30, 80] },
      ],
    },
    clinic: {
      ...clinic,
      name: 'Elm Street Clinic',
      staff: [
        { name: 'Dr. Rivers', title: 'General practice', does: [0, 1] },
        { name: 'Paul Meade', title: 'Physiotherapy', does: [2, 3] },
        { name: 'Marina Shaw', title: 'Nutrition', does: [4, 5] },
        { name: 'Dr. Vance', title: 'Dentistry', does: [6, 7] },
      ],
      services: [
        { name: 'First visit', minutes: 45, price: 85, weight: 3 },
        { name: 'Follow-up visit', minutes: 30, price: 60, weight: 6 },
        { name: 'Physiotherapy session', minutes: 45, price: 65, weight: 7 },
        { name: 'Posture assessment', minutes: 60, price: 80, weight: 2 },
        { name: 'Meal plan', minutes: 60, price: 90, weight: 3 },
        { name: 'Nutrition follow-up', minutes: 30, price: 50, weight: 5 },
        { name: 'Dental check', minutes: 30, price: 55, weight: 4 },
        { name: 'Teeth cleaning', minutes: 45, price: 95, weight: 4 },
      ],
      notes: [
        'Brings previous results.',
        'Prefers the last slot of the day.',
        'Remind the day before.',
        'Invoice to the company.',
        'Comes with a companion.',
      ],
      expenses: [
        { concept: 'Disposable supplies', amount: [50, 160] },
        { concept: 'Cleaning service', amount: [40, 90] },
        { concept: 'Stationery', amount: [10, 35] },
        { concept: 'Dental lab', amount: [70, 190] },
      ],
    },
    workshop: {
      ...workshop,
      name: 'Northside Garage',
      staff: [
        { name: 'Ray', title: 'General mechanics', does: [0, 1, 5] },
        { name: 'Diego', title: 'Brakes and suspension', does: [0, 2] },
        { name: 'Nadia', title: 'Electrics', does: [3, 5] },
        { name: 'Tom', title: 'Tires', does: [4, 0] },
      ],
      services: [
        { name: 'Oil change', minutes: 45, price: 65, weight: 7 },
        { name: 'Full inspection', minutes: 90, price: 110, weight: 3 },
        { name: 'Brakes', minutes: 120, price: 240, weight: 3 },
        { name: 'Computer diagnosis', minutes: 60, price: 80, weight: 5 },
        { name: 'Wheel alignment', minutes: 60, price: 90, weight: 5 },
        { name: 'Battery change', minutes: 30, price: 45, weight: 3 },
      ],
      notes: [
        'Ford Fiesta 2017, gray.',
        'Delivery van, needs it back by noon.',
        'Toyota Corolla 2014, 100,000 miles.',
        'Honda Civic 2016.',
        'Chevrolet Spark 2021, under warranty.',
        'Subaru Outback 2019, green.',
      ],
      expenses: [
        { concept: 'Spare parts', amount: [120, 380] },
        { concept: 'Oil and filters', amount: [80, 210] },
        { concept: 'Used oil pickup', amount: [25, 55] },
        { concept: 'Tools', amount: [30, 120] },
      ],
    },
    pets: {
      ...pets,
      name: 'Pawprint Vets',
      staff: [
        { name: 'Dr. Nolan', title: 'Veterinarian', does: [0, 1, 2] },
        { name: 'Dr. Price', title: 'Veterinarian', does: [0, 1, 3] },
        { name: 'Mica', title: 'Dog grooming', does: [4, 5, 6] },
        { name: 'Bruno', title: 'Baths and care', does: [5, 6] },
      ],
      services: [
        { name: 'Consultation', minutes: 30, price: 60, weight: 6 },
        { name: 'Vaccines', minutes: 30, price: 45, weight: 5 },
        { name: 'Ultrasound', minutes: 45, price: 120, weight: 2 },
        { name: 'Teeth cleaning', minutes: 60, price: 160, weight: 2 },
        { name: 'Bath and trim', minutes: 90, price: 70, weight: 5 },
        { name: 'Bath', minutes: 60, price: 45, weight: 5 },
        { name: 'Nail trim', minutes: 30, price: 18, weight: 3 },
      ],
      notes: [
        'Rocco, poodle.',
        'Misty, cat. Gets nervous.',
        'Simon, labrador.',
        'Nala, adopted mixed breed.',
        'Toby, dachshund. Bites the dryer.',
        'Uma, siamese.',
      ],
      expenses: [
        { concept: 'Vaccines', amount: [100, 280] },
        { concept: 'Shampoo and towels', amount: [30, 80] },
        { concept: 'Disposable supplies', amount: [30, 100] },
        { concept: 'Waste pickup', amount: [20, 50] },
      ],
    },
  },
};

export const FIRST_NAMES: Record<Locale, string[]> = {
  es: 'Valentina Camila Julieta Martina Paula Daniela Andrea Gabriela Florencia Micaela Rocío Agustina Natalia Verónica Laura Mariana Claudia Patricia Silvia Elena Irene Nuria Lorena Beatriz Mateo Joaquín Nicolás Tomás Santiago Facundo Ignacio Gonzalo Franco Hernán Pablo Javier Sergio Rubén Marcos Iván Adrián Emilio Damián Leandro'.split(
    ' ',
  ),
  en: 'Emma Olivia Grace Hannah Chloe Megan Laura Rachel Nora Julia Diane Alice Paula Erin Holly Claire Monica Sandra Judith Vera Iris Naomi Carmen Tessa Liam Noah Ethan Owen Jacob Henry Dylan Peter Simon Martin Colin Trevor Derek Felix Hugo Ian Glenn Wesley Curtis Leon'.split(
    ' ',
  ),
};

export const LAST_NAMES: Record<Locale, string[]> = {
  es: 'Acosta Aguirre Álvarez Arias Barrios Bravo Cabrera Campos Cárdenas Castillo Correa Delgado Domínguez Escobar Espinoza Ferreyra Figueroa Fuentes Gallardo Godoy Guerrero Herrera Ibarra Jiménez Ledesma Leiva Luna Maldonado Medrano Méndez Molina Morales Navarro Núñez Ojeda Ortega Paz Peralta Quintero Ramírez Reyes Rivas Robles Rojas Salas Sandoval Serrano Suárez Toledo Vargas Vega Vera Villalba Zamora'.split(
    ' ',
  ),
  en: 'Abbott Barnes Bennett Bishop Boyd Brooks Burke Carver Chambers Coleman Cooper Curtis Dalton Drake Elliott Ferguson Fletcher Foster Garrett Gibson Graham Griffin Harper Hayes Holland Hudson Keller Lambert Lawson Logan Marsh Mercer Monroe Nash Norris Osborne Palmer Parsons Porter Quinn Ramsey Reeves Rhodes Sawyer Sharpe Sutton Tanner Thorne Tucker Vaughn Walsh Warren Weaver York'.split(
    ' ',
  ),
};
