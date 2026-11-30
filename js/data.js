export const TEAMS = [
  { id: '6A', n: '6º A', l: 1, c: '#FACC15', p: 'Vandigelma / Amanda', r: 'Emilly Sofia' },
  { id: '6B', n: '6º B', l: 1, c: '#EF4444', p: 'Vandigelma / Laura', r: 'Sterfanny' },
  { id: '7A', n: '7º A', l: 1, c: '#06B6D4', p: 'Nilsa', r: 'Lara Mabelle' },
  { id: '7B', n: '7º B', l: 1, c: '#22C55E', p: 'Mágila', r: 'Eduarda Constâncio' },
  { id: '8A', n: '8º A', l: 2, c: '#F97316', p: 'Patrícia', r: 'Guilherme' },
  { id: '8B', n: '8º B', l: 2, c: '#6B7280', p: 'Kleber', r: 'Hellen Ferreira' },
  { id: '9A', n: '9º A', l: 2, c: '#9333EA', p: 'Welliton', r: 'Jhulia Cecília' },
  { id: '9B', n: '9º B', l: 2, c: '#1E3A8A', p: 'Paloma', r: 'Sarah Jamylly' }
];

export const BIM_GRADES = [3, 2.5, 2, 2];

export const BONUS_TASKS = [
  'Confecção de Bandeira',
  'Grito de Guerra Educativo (máx. 1 min)',
  'Tarefa Solidária (Cesta de Higiene)',
  'Lixeira Personalizada',
  'Pôster Informativo no Instagram',
  'Redação'
];

export const CATEGORIES = [
  { k: 'bonus', t: '🎁 Tarefa Bônus' },
  { k: 'perg', t: '❓ Perguntas' },
  { k: 'voz', t: '🎤 A Mais Bela Voz' },
  { k: 'jogos', t: '⚽ Jogos Internos' },
  { k: 'circ', t: '🏃 Circuito / Surpresa' },
  { k: 'pun', t: '🚫 Punição' }
];

export const SURPRISE_TYPES = [
  'Circuito 1º dia',
  'Circuito 2º dia',
  'Prova Surpresa'
];

export const PENALTY_TYPES = [
  {
    label: 'Interferência da torcida (barulho/gritos/assovios)',
    description: 'Punição: interferência da torcida'
  },
  {
    label: 'Papel picado / instrumentos / caixa de som',
    description: 'Punição: papel picado/instrumentos/som'
  }
];

export const RULES_SECTIONS = [
  {
    title: '🎁 Tarefas Bônus',
    text: 'Cada tarefa cumprida dentro do prazo soma +100 pontos. Tarefa não realizada registra 0 pontos.'
  },
  {
    title: '❓ Perguntas',
    text: '+100 pontos para resposta individual correta (30s) e +50 pontos para resposta em equipe correta (1 min). Erro ou ausência sem atestado: 0.'
  },
  {
    title: '🎤 A Mais Bela Voz',
    text: 'Avaliação em Dicção, Ritmo e Afinação (50 a 100 pontos por critério), totalizando entre 150 e 300 pontos.'
  },
  {
    title: '⚽ Jogos Internos & Circuito',
    text: 'Pontuação livre conforme desempenho nos Jogos Internos, Circuito (1º e 2º dias) e Prova Surpresa.'
  },
  {
    title: '🚫 Punições',
    text: 'Desconto de pontos por interferência da torcida (barulho, gritos, assovios) ou uso de papel picado, instrumentos e caixa de som.'
  },
  {
    title: '🎓 Nota do 4º Bimestre',
    text: 'Por nível: 1º lugar recebe 3,0 pts; 2º lugar recebe 2,5 pts; 3º e 4º lugares recebem 2,0 pts por disciplina.'
  }
];

export function getTeamById(id) {
  return TEAMS.find((team) => team.id === id);
}

export function getCategoryByKey(key) {
  return CATEGORIES.find((category) => category.k === key);
}
