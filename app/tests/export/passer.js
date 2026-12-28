/** Fait passer des programmes dans un moteur et note tout ce qui en sort. Lu par Node et par Rhino : JavaScript ancien seulement. */
function passer(creerMoteur, programmes) {
  return programmes.map(function (source) {
    var temps = 0, image = false, sorties = [], scene = null, aEcrire = [], masques = [], sons = []
    try {
      var moteur = creerMoteur(function () { return (temps += 0.02) }, function (a) {
        if (a.genre === 'image') {
          image = true
          a.messages.forEach(function (m) { sorties.push(m.genre + ' ' + m.texte) })
          if (a.scene) scene = a.scene
          if (a.sons) sorties.push(a.sons)
        } else {
          sorties.push(a)
          if (a.genre === 'enregistrerImage') aEcrire.push(a)
          if (a.genre === 'masque') masques.push(a)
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
    return JSON.stringify([source, sorties, scene])
  })
}
