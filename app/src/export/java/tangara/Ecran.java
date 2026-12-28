package tangara;

import java.awt.Color;
import java.awt.Cursor;
import java.awt.Graphics;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.event.MouseAdapter;
import java.awt.event.MouseEvent;
import java.awt.geom.Rectangle2D;
import java.util.List;
import javax.swing.JPanel;

/** L'écran de Tangara, de 640 sur 480, ou la partie choisie par un Cadre. Il est agrandi pour remplir la fenêtre. */
class Ecran extends JPanel {
  static final int LARGEUR = 640;
  static final int HAUTEUR = 480;
  private static final Color CIEL = new Color(0xe6f5f8);
  private static final Color SOL = new Color(0x9cc7d5);
  private List<Dessin> dessins = List.of();
  private Moteur moteur;
  private Rectangle2D partie = new Rectangle2D.Double(0, 0, LARGEUR, HAUTEUR);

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
        setCursor(Cursor.getPredefinedCursor(d != null && d.montreMain() ? Cursor.HAND_CURSOR : Cursor.DEFAULT_CURSOR));
      }
    };
    addMouseListener(souris);
    addMouseMotionListener(souris);
  }

  void demarrer(Moteur moteur) {
    this.moteur = moteur;
  }

  /** La partie visible de l'écran, dans les coordonnées du programme. */
  Rectangle2D partie() {
    return partie;
  }

  void montrer(List<Dessin> dessins) {
    this.dessins = dessins;
    partie = new Rectangle2D.Double(0, 0, LARGEUR, HAUTEUR);
    // Comme dans l'ancien Tangara, le plus grand Cadre décide.
    double plusGrand = 0;
    for (Dessin d : dessins) {
      if (!(d instanceof Dessin.Cadre) || d.largeur * d.hauteur <= plusGrand) continue;
      plusGrand = d.largeur * d.hauteur;
      partie = new Rectangle2D.Double(d.x, d.y, d.largeur, d.hauteur);
    }
    repaint();
  }

  private double echelle() {
    return Math.min(getWidth() / partie.getWidth(), getHeight() / partie.getHeight());
  }

  private Dessin sous(MouseEvent e) {
    double k = echelle();
    double x = partie.getX() + (e.getX() - (getWidth() - partie.getWidth() * k) / 2) / k;
    double y = partie.getY() + (e.getY() - (getHeight() - partie.getHeight() * k) / 2) / k;
    if (!partie.contains(x, y)) return null;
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
    g.translate((getWidth() - partie.getWidth() * k) / 2, (getHeight() - partie.getHeight() * k) / 2);
    g.scale(k, k);
    g.translate(-partie.getX(), -partie.getY());
    g.clip(partie);
    int horizon = (int) (HAUTEUR * 0.62);
    g.setColor(CIEL);
    g.fill(partie);
    g.setColor(SOL);
    g.fill(new Rectangle2D.Double(partie.getX(), horizon, partie.getWidth(), Math.max(0, partie.getMaxY() - horizon)));
    for (Dessin d : dessins) d.montrer(g);
    g.dispose();
    // Sous Linux, l'image ne part à l'écran qu'à ce moment-là.
    java.awt.Toolkit.getDefaultToolkit().sync();
  }
}
