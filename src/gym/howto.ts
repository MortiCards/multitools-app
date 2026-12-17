// Cómo se hace cada ejercicio: pasos cortos y un consejo clave.
// Imágenes: free-exercise-db (dominio público), en public/exercises/<id>-0.jpg y -1.jpg

export interface HowTo {
  steps: string[]
  tip: string
  images: boolean
}

const H = (steps: string[], tip: string, images = true): HowTo => ({ steps, tip, images })

export const HOWTO: Record<string, HowTo> = {
  'back-squat': H(['Barra apoyada en la parte alta de la espalda, pies al ancho de hombros.', 'Baja llevando la cadera atrás y abajo hasta que los muslos queden paralelos al suelo.', 'Sube empujando el suelo con todo el pie.'], 'Rodillas en la dirección de las puntas de los pies y espalda neutra.'),
  'leg-press': H(['Siéntate con la espalda pegada al respaldo y los pies en el centro de la plataforma.', 'Quita los seguros y baja hasta que las rodillas formen unos 90°.', 'Empuja sin bloquear del todo las rodillas arriba.'], 'No despegues la zona lumbar del asiento al bajar.'),
  'goblet-squat': H(['Sujeta una mancuerna vertical pegada al pecho.', 'Baja en sentadilla con el pecho alto y los codos entre las rodillas.', 'Sube empujando con los talones.'], 'Mantén el peso cerca del cuerpo todo el recorrido.'),
  'bw-squat': H(['Pies al ancho de hombros, brazos al frente.', 'Baja como si te sentaras en una silla.', 'Sube apretando glúteos.'], 'Talones siempre apoyados.'),
  'box-squat': H(['Colócate delante de un banco o caja.', 'Baja controlando hasta rozar el banco con los glúteos.', 'Sube sin rebotar.'], 'Ideal para aprender la profundidad sin cargar la rodilla.'),
  deadlift: H(['Barra sobre la mitad del pie, agárrala con las manos fuera de las piernas.', 'Pecho alto y espalda recta, empuja el suelo con las piernas.', 'Termina de pie con la cadera extendida y vuelve a bajar controlando.'], 'La barra sube pegada a las piernas; nunca redondees la espalda.'),
  rdl: H(['De pie con la barra a la altura de los muslos y rodillas un poco flexionadas.', 'Lleva la cadera atrás bajando la barra pegada a las piernas hasta notar los isquios.', 'Vuelve empujando la cadera adelante.'], 'Es un movimiento de cadera, no de espalda.'),
  'db-rdl': H(['Una mancuerna en cada mano delante de los muslos.', 'Cadera atrás y rodillas suaves, baja hasta media espinilla.', 'Sube apretando glúteos.'], 'Espalda recta y mancuernas cerca de las piernas.'),
  'hip-thrust': H(['Espalda alta apoyada en un banco y barra sobre la cadera.', 'Pies apoyados, sube la cadera hasta quedar en línea con el tronco.', 'Baja controlando.'], 'Barbilla recogida y aprieta glúteos arriba 1 segundo.'),
  'glute-bridge': H(['Tumbado boca arriba, rodillas flexionadas y pies en el suelo.', 'Sube la cadera apretando glúteos.', 'Baja despacio sin tocar del todo el suelo.'], 'Empuja con los talones.'),
  lunges: H(['De pie con una mancuerna en cada mano.', 'Da un paso largo al frente y baja hasta que la rodilla de atrás casi toque el suelo.', 'Vuelve empujando con la pierna de delante y alterna.'], 'Tronco recto y rodilla delantera sobre el pie.'),
  bulgarian: H(['Pie de atrás apoyado en un banco, mancuernas en las manos.', 'Baja recto hasta que el muslo delantero quede paralelo.', 'Sube con la pierna de delante.'], 'Haz todas las repeticiones de una pierna y luego la otra.'),
  'bw-lunge': H(['De pie, manos en la cintura.', 'Paso al frente y baja hasta casi tocar el suelo con la rodilla de atrás.', 'Vuelve y alterna piernas.'], 'Paso largo para no cargar la rodilla.'),
  'step-up': H(['Delante de un banco o escalón estable.', 'Sube con una pierna empujando con el talón.', 'Baja controlando y repite.'], 'Que trabaje la pierna de arriba, no te impulses con la de abajo.'),
  'leg-ext': H(['Siéntate con el rodillo sobre los tobillos.', 'Extiende las piernas hasta casi bloquear.', 'Baja despacio.'], 'Aguanta 1 segundo arriba.'),
  'wall-sit': H(['Espalda contra la pared.', 'Baja hasta que las rodillas formen 90°.', 'Aguanta el tiempo indicado.'], 'Rodillas sobre los tobillos, no por delante.', false),
  'leg-curl': H(['Túmbate boca abajo con el rodillo sobre los tobillos.', 'Lleva los talones hacia los glúteos.', 'Baja controlando.'], 'No levantes la cadera del banco.'),
  nordic: H(['De rodillas con los tobillos sujetos.', 'Déjate caer hacia delante lo más lento posible frenando con los isquios.', 'Apóyate con las manos y vuelve ayudándote.'], 'Empieza con poco recorrido; es muy exigente.'),
  'calf-raise': H(['De pie con las puntas en un escalón.', 'Sube de puntillas todo lo que puedas.', 'Baja hasta estirar el gemelo.'], 'Movimiento lento, sin rebotes.'),
  'calf-machine': H(['Colócate en la máquina con las puntas en la plataforma.', 'Sube los talones al máximo.', 'Baja estirando.'], 'Pausa de 1 segundo arriba.'),
  bench: H(['Tumbado, ojos bajo la barra, agarre algo más ancho que los hombros.', 'Baja la barra a la parte baja del pecho.', 'Empuja hasta estirar los brazos.'], 'Escápulas juntas y pies firmes en el suelo.'),
  'db-bench': H(['Tumbado en el banco con una mancuerna en cada mano.', 'Baja hasta la altura del pecho con los codos a unos 45°.', 'Empuja hacia arriba juntando ligeramente.'], 'Controla la bajada.'),
  'incline-db': H(['Banco inclinado a unos 30°.', 'Baja las mancuernas a los lados del pecho alto.', 'Empuja hacia arriba.'], 'No arquees en exceso la zona lumbar.'),
  pushup: H(['Manos algo más abiertas que los hombros, cuerpo recto.', 'Baja el pecho casi hasta el suelo.', 'Empuja hasta estirar los brazos.'], 'Abdomen apretado: que no se hunda la cadera.'),
  'incline-pushup': H(['Manos en un banco o mesa, cuerpo recto.', 'Baja el pecho hacia el borde.', 'Empuja de vuelta.'], 'Cuanto más alto el apoyo, más fácil.'),
  ohp: H(['De pie, barra a la altura de los hombros.', 'Empuja la barra por encima de la cabeza.', 'Baja controlando a los hombros.'], 'Glúteos y abdomen apretados para no arquear la espalda.'),
  'db-ohp': H(['Sentado o de pie, mancuernas a la altura de los hombros.', 'Empuja hacia arriba hasta estirar los brazos.', 'Baja despacio.'], 'No bloquees los codos de golpe.'),
  'pike-pushup': H(['Posición de flexión con la cadera muy alta (forma de V).', 'Flexiona los codos bajando la cabeza hacia el suelo.', 'Empuja de vuelta.'], 'Trabaja hombros; acerca los pies a las manos para hacerlo más difícil.', false),
  landmine: H(['Barra con un extremo anclado en una esquina o soporte.', 'Sujeta el otro extremo a la altura del hombro.', 'Empuja hacia arriba y adelante y baja controlando.'], 'Más amable con el hombro que el press militar.', false),
  'cable-fly': H(['Entre dos poleas altas, un agarre en cada mano.', 'Con los codos algo flexionados, junta las manos delante del pecho.', 'Abre despacio.'], 'Siente el estiramiento del pecho al abrir.'),
  'db-fly': H(['Tumbado con las mancuernas arriba y codos un poco flexionados.', 'Abre los brazos en arco hasta notar el pecho.', 'Vuelve a juntar arriba.'], 'Peso moderado: es un ejercicio de estiramiento.'),
  'lateral-raise': H(['De pie con una mancuerna en cada mano a los lados.', 'Sube los brazos hacia los lados hasta la altura de los hombros.', 'Baja despacio.'], 'Codos ligeramente flexionados y sin balanceo.'),
  'cable-lateral': H(['De lado a una polea baja, agarre con la mano contraria.', 'Sube el brazo hacia el lado hasta el hombro.', 'Baja controlando.'], 'La polea mantiene tensión todo el recorrido.'),
  'barbell-row': H(['Inclinado unos 45° con la espalda recta y la barra colgando.', 'Lleva la barra al abdomen juntando escápulas.', 'Baja controlando.'], 'No uses impulso con la espalda.'),
  'cable-row': H(['Sentado en la polea con los pies apoyados.', 'Tira del agarre hacia el abdomen sacando pecho.', 'Estira los brazos despacio.'], 'El tronco quieto: tiran los brazos y la espalda.'),
  'db-row': H(['Rodilla y mano apoyadas en el banco, mancuerna en la otra mano.', 'Tira de la mancuerna hacia la cadera.', 'Baja estirando el brazo.'], 'Codo pegado al cuerpo.'),
  'inverted-row': H(['Túmbate bajo una barra baja o mesa y agárrala.', 'Con el cuerpo recto, tira del pecho hacia la barra.', 'Baja controlando.'], 'Más vertical = más fácil.'),
  pullup: H(['Cuelga de la barra con agarre algo más ancho que los hombros.', 'Sube hasta que la barbilla pase la barra.', 'Baja del todo controlando.'], 'Si aún no puedes, usa banda o máquina asistida.'),
  'lat-pulldown': H(['Sentado con los muslos sujetos y agarre ancho.', 'Baja la barra al pecho alto sacando pecho.', 'Sube despacio estirando los brazos.'], 'No tires detrás de la nuca.'),
  'band-pulldown': H(['Banda anclada en alto, un extremo en cada mano.', 'Tira hacia el pecho juntando escápulas.', 'Vuelve despacio.'], 'Mantén los hombros lejos de las orejas.', false),
  'face-pull': H(['Polea a la altura de la cara con cuerda.', 'Tira hacia la cara separando las manos.', 'Vuelve despacio.'], 'Codos altos; muy bueno para la salud del hombro.'),
  'reverse-fly': H(['Inclinado hacia delante con una mancuerna en cada mano.', 'Abre los brazos hacia los lados juntando escápulas.', 'Baja despacio.'], 'Peso ligero y movimiento controlado.'),
  curl: H(['De pie con las mancuernas a los lados, palmas al frente.', 'Flexiona los codos subiendo las mancuernas.', 'Baja despacio.'], 'Codos quietos pegados al cuerpo.'),
  'hammer-curl': H(['Mancuernas a los lados con las palmas mirándose.', 'Sube flexionando el codo.', 'Baja despacio.'], 'Sin balancear el cuerpo.'),
  'chinup-neg': H(['Sube a la barra con ayuda de un banco, agarre con palmas hacia ti.', 'Desde arriba, baja lo más lento posible (3–5 s).', 'Vuelve a subir con el banco y repite.'], 'Fortalece para llegar a hacer dominadas.'),
  pushdown: H(['Polea alta con barra o cuerda, codos pegados al cuerpo.', 'Empuja hacia abajo hasta estirar los brazos.', 'Sube hasta 90° despacio.'], 'Solo se mueven los antebrazos.'),
  'overhead-ext': H(['Sujeta una mancuerna con las dos manos sobre la cabeza.', 'Baja la mancuerna detrás de la cabeza flexionando los codos.', 'Estira de nuevo.'], 'Codos apuntando al frente.'),
  'bench-dip': H(['Manos en el borde de un banco, piernas estiradas al frente.', 'Baja flexionando los codos hasta unos 90°.', 'Empuja hacia arriba.'], 'Flexiona las rodillas para hacerlo más fácil.'),
  diamond: H(['Flexión con las manos juntas formando un rombo bajo el pecho.', 'Baja el pecho hacia las manos.', 'Empuja de vuelta.'], 'Trabaja sobre todo los tríceps; apoya rodillas si cuesta.', false),
  plank: H(['Apoya antebrazos y puntas de los pies.', 'Cuerpo recto de la cabeza a los talones.', 'Aguanta el tiempo indicado.'], 'Aprieta glúteos y abdomen; no levantes la cadera.'),
  'dead-bug': H(['Boca arriba con brazos al techo y rodillas a 90°.', 'Estira un brazo y la pierna contraria sin despegar la zona lumbar.', 'Vuelve y alterna.'], 'Lento y con la espalda pegada al suelo.'),
  pallof: H(['De lado a una polea a la altura del pecho, agarre con las dos manos.', 'Empuja las manos al frente sin dejar que la polea te gire.', 'Vuelve al pecho.'], 'Haz las mismas repeticiones de cada lado.'),
  'hanging-knee': H(['Cuelga de una barra con los brazos estirados.', 'Sube las rodillas hacia el pecho.', 'Baja despacio sin balancearte.'], 'Si el agarre falla, hazlo en paralelas o banco.'),
}
