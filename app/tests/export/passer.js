/** Fait passer des programmes dans un moteur et note tout ce qui en sort. Lu par Node et par Rhino : JavaScript ancien seulement. */
function passer(creerMoteur, programmes) {
  var PROGRAMMES = {
    'jeu.tgr': 'cadre = new Cadre(); rex = new Personnage("chien"); tangara.attendre(300); rex.avancer(20); tangara.définirTitre("Jeu"); tangara.écrire("jeu");',
    'faux.tgr': 'x = 1;\nx.avancer(3);',
    'moi.tgr': 'f = new Fenêtre("moi.tgr");'
  }
  return programmes.map(function (source) {
    var temps = 0, image = false, sorties = [], scene = null, fenetres = null, aEcrire = [], masques = [], sons = [], autres = [], arbres = {}
    try {
      var moteur = creerMoteur(function () { return (temps += 0.02) }, function (a) {
        if (a.genre === 'image') {
          image = true
          a.messages.forEach(function (m) { sorties.push(m.genre + ' ' + m.texte) })
          if (a.scene) {
            scene = a.scene
            fenetres = a.fenetres || null
          }
          if (a.sons) sorties.push(a.sons)
        } else {
          sorties.push(a)
          if (a.genre === 'enregistrerImage') aEcrire.push(a)
          if (a.genre === 'masque') masques.push(a)
          if (a.genre === 'photo' || a.genre === 'choisirFichier' || a.genre === 'arbre' || a.genre === 'lireProgramme' || a.genre === 'lireVideo') autres.push(a)
          if (a.genre === 'enregistrerSon' || a.genre === 'micro') sons.push(a)
        }
      })
      moteur.recevoir({ genre: 'images', numero: 0, images: [{ nom: 'chateau.png', source: 'c', largeur: 240, hauteur: 230 }, { nom: 'Images/Étoile.gif', source: 'e', largeur: 100, hauteur: 100 }], sons: [{ nom: 'miaou.wav', source: 'm', duree: 850 }] })
      moteur.recevoir({ genre: 'executer', source: source, numero: 1 })
      for (var tour = 0; tour < 400 && temps < 4000; tour++) {
        var delai = moteur.avancer()
        var ecrit = aEcrire.shift()
        if (ecrit) moteur.recevoir({ genre: 'imageEnregistree', numero: ecrit.numero, image: { nom: ecrit.dessin.nom, source: 'n', largeur: ecrit.dessin.largeur, hauteur: ecrit.dessin.hauteur }, probleme: null })
        var masque = masques.shift()
        if (masque) moteur.recevoir({ genre: 'masqueLu', numero: masque.numero, resume: null })
        var autre = autres.shift()
        // Une photo rouge, sauf en haut à gauche.
        if (autre && autre.genre === 'photo') moteur.recevoir({ genre: 'photoPrise', numero: autre.numero, pixels: { lire: function (x, y) { return x + y ? 0xff0000 : 0x123456 }, contient: function (c) { return c === 0xff0000 } } })
        else if (autre && autre.genre === 'arbre') {
          var voulu = autre.demande, connu = arbres[voulu.nom] || null, existe = !!voulu.ecrire && !voulu.ecrire.remplacer && !!connu
          if (voulu.ecrire && !existe) arbres[voulu.nom] = voulu.ecrire.contenu
          moteur.recevoir({ genre: 'arbreFini', numero: autre.numero, reponse: { contenu: voulu.ecrire ? null : connu, existe: existe, noms: Object.keys(arbres), probleme: null } })
        } else if (autre && autre.genre === 'lireProgramme') {
          moteur.recevoir({ genre: 'programmeLu', numero: autre.numero, reponse: { nom: autre.nom, contenu: PROGRAMMES[autre.nom] || null, noms: Object.keys(PROGRAMMES) } })
        } else if (autre && autre.genre === 'lireVideo') {
          moteur.recevoir({ genre: 'videoLue', numero: autre.numero, reponse: { video: autre.nom === 'video.mov' ? { nom: 'video.mov', source: 'v', largeur: 320, hauteur: 240, duree: 5000 } : null, noms: ['video.mov', 'abimee.mp4'] } })
        } else if (autre) moteur.recevoir({ genre: 'fichierChoisi', numero: autre.numero, choix: { nom: 'Images/lune.png', image: { nom: 'Images/lune.png', source: 'l', largeur: 60, hauteur: 60 }, son: null, existants: [] } })
        var son = sons.shift()
        if (son && son.etape === 'commencer') moteur.recevoir({ genre: 'microOuvert', numero: son.numero, probleme: null })
        else if (son && son.etape !== 'abandonner') moteur.recevoir({ genre: 'sonPret', numero: son.numero, son: { nom: son.son ? son.son.nom : '', source: 'v', duree: 3000 }, probleme: null })
        if (image) {
          image = false
          moteur.recevoir({ genre: 'imageAffichee' })
        } else if (delai === null) break
        temps += delai || 0
      }
    } catch (e) {
      sorties.push('PANNE ' + e)
    }
    return JSON.stringify([source, sorties, scene, fenetres])
  })
}
