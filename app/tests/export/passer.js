/** Fait passer des programmes dans un moteur et note tout ce qui en sort. Lu par Node et par Rhino : JavaScript ancien seulement. */
function passer(creerMoteur, programmes) {
  return programmes.map(function (source) {
    var temps = 0, image = false, sorties = [], scene = null
    try {
      var moteur = creerMoteur(function () { return (temps += 0.02) }, function (a) {
        if (a.genre === 'image') {
          image = true
          a.messages.forEach(function (m) { sorties.push(m.genre + ' ' + m.texte) })
          if (a.scene) scene = a.scene
        } else sorties.push(a)
      })
      moteur.recevoir({ genre: 'executer', source: source, numero: 1 })
      for (var tour = 0; tour < 400 && temps < 4000; tour++) {
        var delai = moteur.avancer()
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
