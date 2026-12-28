package tangara;

import java.awt.Color;
import java.awt.Cursor;
import java.awt.Graphics;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.event.MouseAdapter;
import java.awt.event.MouseEvent;
import java.util.List;
import javax.swing.JPanel;

/** L'écran de Tangara : toujours 640 sur 480, agrandi pour remplir la fenêtre. */
class Ecran extends JPanel {
  static final int LARGEUR = 640;
  static final int HAUTEUR = 480;
  private static final Color CIEL = new Color(0xe6f5f8);
  private static final Color SOL = new Color(0x9cc7d5);
  private List<Dessin> dessins = List.of();
  private Moteur moteur;

  Ecran() {
    setBackground(new Color(0x11191d));
    MouseAdapter souris = new MouseAdapter() {
      private Dessin enfonce;

      @Override
      public void mousePressed(MouseEvent e) {
        enfonce = sous(e);
      }

      /** Comme dans Tangara, un clic compte si on relâche sur le même objet. */
      @Override
      public void mouseReleased(MouseEvent e) {
        Dessin d = sous(e);
        if (d != null && enfonce != null && d.id == enfonce.id && moteur != null) moteur.cliquer(d.id);
        enfonce = null;
      }

      @Override
      public void mouseMoved(MouseEvent e) {
        Dessin d = sous(e);
        setCursor(Cursor.getPredefinedCursor(d != null && d.estBouton() ? Cursor.HAND_CURSOR : Cursor.DEFAULT_CURSOR));
      }
    };
    addMouseListener(souris);
    addMouseMotionListener(souris);
  }

  void demarrer(Moteur moteur) {
    this.moteur = moteur;
  }

  void montrer(List<Dessin> dessins) {
    this.dessins = dessins;
    repaint();
  }

  private double echelle() {
    return Math.min(getWidth() / (double) LARGEUR, getHeight() / (double) HAUTEUR);
  }

  private Dessin sous(MouseEvent e) {
    double k = echelle();
    double x = (e.getX() - (getWidth() - LARGEUR * k) / 2) / k;
    double y = (e.getY() - (getHeight() - HAUTEUR * k) / 2) / k;
    for (int i = dessins.size() - 1; i >= 0; i--) if (dessins.get(i).cliquable(x, y)) return dessins.get(i);
    return null;
  }

  @Override
  protected void paintComponent(Graphics g0) {
    super.paintComponent(g0);
    Graphics2D g = (Graphics2D) g0.create();
    g.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
    g.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING, RenderingHints.VALUE_TEXT_ANTIALIAS_ON);
    g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BICUBIC);
    g.setRenderingHint(RenderingHints.KEY_STROKE_CONTROL, RenderingHints.VALUE_STROKE_PURE);
    double k = echelle();
    g.translate((getWidth() - LARGEUR * k) / 2, (getHeight() - HAUTEUR * k) / 2);
    g.scale(k, k);
    g.clipRect(0, 0, LARGEUR, HAUTEUR);
    int horizon = (int) (HAUTEUR * 0.62);
    g.setColor(CIEL);
    g.fillRect(0, 0, LARGEUR, horizon);
    g.setColor(SOL);
    g.fillRect(0, horizon, LARGEUR, HAUTEUR - horizon);
    for (Dessin d : dessins) d.dessiner(g);
    g.dispose();
    // Sous Linux, l'image ne part à l'écran qu'à ce moment-là.
    java.awt.Toolkit.getDefaultToolkit().sync();
  }
}
