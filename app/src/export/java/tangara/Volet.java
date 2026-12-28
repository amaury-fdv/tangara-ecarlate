package tangara;

import java.awt.Color;
import java.awt.Dimension;
import java.awt.Point;
import java.awt.event.WindowAdapter;
import java.awt.event.WindowEvent;
import java.util.List;
import javax.swing.JDialog;
import javax.swing.Timer;

/** Une fenêtre ouverte par le programme de l'élève avec l'objet Fenêtre. Elle reste devant celle du programme. */
class Volet extends JDialog {
  private final Ecran ecran;
  private final Fenetre parent;
  private final double echelle;
  /** Le nombre de fenêtres ouvertes avant elle : chacune s'ouvre un peu plus loin que la précédente. */
  private final int rang;
  private Dimension taille;
  private final Timer cadrage = new Timer(Fenetre.ATTENTE_CADRE_MS, e -> cadrer());

  Volet(Fenetre parent, int id, int rang, double echelle, Moteur moteur) {
    super(parent, false);
    this.parent = parent;
    this.rang = rang;
    this.echelle = echelle;
    ecran = new Ecran(id);
    ecran.demarrer(moteur);
    getContentPane().setBackground(new Color(0x11191d));
    add(ecran);
    setMinimumSize(new Dimension(200, 150));
    // C'est le moteur qui ferme : il arrête d'abord ce qui s'exécute dedans.
    setDefaultCloseOperation(DO_NOTHING_ON_CLOSE);
    addWindowListener(new WindowAdapter() {
      @Override
      public void windowClosing(WindowEvent e) {
        moteur.fermerFenetre(id);
      }

      @Override
      public void windowActivated(WindowEvent e) {
        moteur.passerDevant(id);
      }
    });
    cadrage.setRepeats(false);
  }

  void montrer(String titre, List<Dessin> dessins) {
    setTitle(titre);
    ecran.montrer(dessins);
    if (!voulue().equals(taille)) cadrage.start();
  }

  void fermer() {
    cadrage.stop();
    ecran.montrer(List.of());
    dispose();
  }

  private Dimension voulue() {
    return new Dimension((int) Math.round(ecran.partie().getWidth() * echelle), (int) Math.round(ecran.partie().getHeight() * echelle));
  }

  /** Lui donne la taille de son Cadre. La première fois, l'ouvre. */
  void cadrer() {
    if (voulue().equals(taille)) return;
    taille = voulue();
    ecran.setPreferredSize(taille);
    pack();
    if (isVisible()) return;
    setLocationRelativeTo(parent);
    Point p = getLocation();
    setLocation(p.x + (rang + 1) * 32, p.y + (rang + 1) * 32);
    setVisible(true);
    ecran.requestFocusInWindow();
  }
}
