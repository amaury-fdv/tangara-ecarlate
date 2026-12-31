import { lireEntier } from '../langage/bibliotheque'
import { Attente, ErreurTangara, enTexte, estObjet, sansAccents, type Classe, type Interprete, type Objet } from '../langage'
import type { Monde } from './monde'
import { dossierDe } from './noms'
import { lireProgramme } from './programmes'

/** Objets déjà présents dans chaque programme : tangara, écran et outils. */
export interface ObjetFourni extends Objet {
  monde: Monde
  interprete: () => Interprete
}

const deuxChiffres = (n: number) => String(n).padStart(2, '0')

export const CLASSE_TANGARA: Classe = {
  nom: 'tangara',
  description: 'Le programme lui-même : écrire un message, attendre, recommencer.',
  constructeurs: [],
  commandes: [
    {
      nom: 'écrire',
      description: 'Écrit un message.',
      parametres: [{ nom: 'message', type: 'tout' }],
      exemple: 'écrire("bonjour")',
      executer: (o: ObjetFourni, [message]) => o.monde.ecrire(enTexte(message)),
    },
    {
      nom: 'attendre',
      description: 'Attend avant de continuer. 1000 vaut une seconde.',
      parametres: [{ nom: 'millisecondes', type: 'entier' }],
      exemple: 'attendre(1000)',
      executer: (_, [ms]) => new Attente(Math.max(0, ms)),
    },
    {
      nom: 'pause',
      description: 'Arrête le mouvement des objets.',
      parametres: [],
      exemple: 'pause()',
      executer: (o: ObjetFourni) => void (o.monde.fige = true),
    },
    {
      nom: 'reprendre',
      description: 'Remet les objets en mouvement.',
      parametres: [],
      exemple: 'reprendre()',
      executer: (o: ObjetFourni) => void (o.monde.fige = false),
    },
    {
      nom: 'initialiser',
      description: 'Efface l\'écran et oublie toutes les variables.',
      parametres: [],
      exemple: 'initialiser()',
      executer: (o: ObjetFourni) => o.monde.reinitialiser(),
    },
    {
      nom: 'chargerProgramme',
      description: 'Lance un autre programme ici. Celui-ci continue ensuite.',
      parametres: [{ nom: 'programme', type: 'texte' }],
      exemple: 'chargerProgramme("deux-amis.tgr")',
      executer: (o: ObjetFourni, [nom]) => {
        const { monde } = o
        return lireProgramme(monde, nom, (trouve, contenu) => {
          monde.lieu = dossierDe(trouve)
          return monde.inclure(trouve, contenu)
        })
      },
    },
    {
      nom: 'quitter',
      description: 'Arrête le programme. Un programme exporté ferme aussi sa fenêtre.',
      parametres: [],
      exemple: 'quitter()',
      executer: (o: ObjetFourni) => {
        o.monde.quitter()
        // Rien de ce qui est écrit après ne se fait.
        return new Attente(0, () => false)
      },
    },
    {
      nom: 'définirTitre',
      description: 'Donne un titre au programme. Le programme exporté l\'affiche en haut de sa fenêtre.',
      parametres: [{ nom: 'titre', type: 'texte' }],
      exemple: 'définirTitre("Mon jeu")',
      executer: (o: ObjetFourni, [titre]) => o.monde.nommer(titre),
    },
    {
      nom: 'maintenant',
      description: 'Donne la date et l\'heure, dans un texte.',
      parametres: [],
      exemple: 'maintenant()',
      executer: () => {
        const d = new Date()
        return `${deuxChiffres(d.getDate())}-${deuxChiffres(d.getMonth() + 1)}-${d.getFullYear()}_${deuxChiffres(d.getHours())}-${deuxChiffres(d.getMinutes())}-${deuxChiffres(d.getSeconds())}`
      },
    },
  ],
}

export const CLASSE_ECRAN: Classe = {
  nom: 'écran',
  description: 'La zone où les objets apparaissent.',
  constructeurs: [],
  commandes: [
    { nom: 'effacer', description: 'Enlève tous les objets de l\'écran.', parametres: [], exemple: 'effacer()', executer: (o: ObjetFourni) => o.monde.effacer() },
    { nom: 'récupérerLargeur', description: 'Donne la largeur de l\'écran.', parametres: [], exemple: 'récupérerLargeur()', executer: (o: ObjetFourni) => o.monde.ecran().largeur },
    { nom: 'récupérerHauteur', description: 'Donne la hauteur de l\'écran.', parametres: [], exemple: 'récupérerHauteur()', executer: (o: ObjetFourni) => o.monde.ecran().hauteur },
    // Pour les anciens programmes : le plus grand cadre décide maintenant tout seul de la taille.
    { nom: 'ajusterTaille', description: 'Donne au programme exporté la taille du plus grand cadre. C\'est déjà le cas sans cette commande.', parametres: [], exemple: 'ajusterTaille()', executer: () => undefined },
  ],
}

export const CLASSE_OUTILS: Classe = {
  nom: 'outils',
  description: 'Des aides pour les textes, les nombres et les objets.',
  constructeurs: [],
  commandes: [
    {
      nom: 'comparerTextes',
      description: 'Dit si deux textes sont identiques.',
      parametres: [{ nom: 'texte1', type: 'texte' }, { nom: 'texte2', type: 'texte' }],
      exemple: 'comparerTextes("a", "b")',
      executer: (_, [a, b]) => a === b,
    },
    {
      nom: 'comparerType',
      description: 'Dit si un objet a été créé avec ce modèle.',
      parametres: [{ nom: 'objet', type: 'tout' }, { nom: 'modèle', type: 'texte' }],
      exemple: 'comparerType(chat, Personnage)',
      executer: (_, [objet, modele]) => estObjet(objet) && sansAccents(objet.classe.nom) === sansAccents(modele),
    },
    {
      nom: 'convertirTexteEnNombre',
      description: 'Transforme un texte comme "12" en nombre.',
      parametres: [{ nom: 'texte', type: 'texte' }],
      exemple: 'convertirTexteEnNombre("12")',
      executer: (_, [texte]) => lireEntier(texte),
    },
    {
      nom: 'convertirNombreEnTexte',
      description: 'Transforme un nombre en texte.',
      parametres: [{ nom: 'nombre', type: 'tout' }],
      exemple: 'convertirNombreEnTexte(12)',
      executer: (_, [nombre]) => enTexte(nombre),
    },
    {
      nom: 'récupérerObjet',
      description: 'Retrouve un objet grâce à son nom.',
      parametres: [{ nom: 'nom', type: 'texte' }],
      exemple: 'récupérerObjet("chat")',
      executer: (o: ObjetFourni, [nom]) => {
        const valeur = o.interprete().variable(nom)
        if (valeur === undefined) throw new ErreurTangara(`aucun objet ne s'appelle ${nom}`, 'Vérifie le nom écrit entre guillemets.')
        return valeur
      },
    },
    {
      nom: 'récupérerNomObjet',
      description: 'Donne le nom d\'un objet, dans un texte.',
      parametres: [{ nom: 'objet', type: 'tout' }],
      exemple: 'récupérerNomObjet(chat)',
      executer: (o: ObjetFourni, [objet]) => (estObjet(objet) ? o.interprete().nomDe(objet) : null),
    },
  ],
}
