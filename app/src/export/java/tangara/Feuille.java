package tangara;

import java.awt.BasicStroke;
import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.geom.Ellipse2D;
import java.awt.geom.Line2D;
import java.awt.geom.Path2D;
import java.awt.geom.Rectangle2D;
import java.awt.image.BufferedImage;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.List;

/**
 * La feuille de l'objet Dessin. src/interface/feuille.ts fait la même chose dans Tangara : changer l'un oblige à changer l'autre.
 */
class Feuille {
  private static final int EPAISSEUR = 2;
  private static final int GOMME = 16;
  /** Écart de couleur que « remplir » accepte : le bord d'un trait n'est jamais net. */
  private static final int TOLERANCE = 20;
  private final List<String> faits = new ArrayList<>();
  private BufferedImage image;

  /** Peint les gestes nouveaux. Si l'un des anciens a disparu, recommence tout. */
  BufferedImage peindre(int largeur, int hauteur, List<String> gestes) {
    boolean suite = image != null && image.getWidth() == largeur && image.getHeight() == hauteur && faits.size() <= gestes.size() && faits.equals(gestes.subList(0, faits.size()));
    if (!suite) {
      image = new BufferedImage(largeur, hauteur, BufferedImage.TYPE_INT_RGB);
      faits.clear();
      blanchir();
    }
    for (String geste : gestes.subList(faits.size(), gestes.size())) {
      String[] parties = geste.split("\\|", 3);
      if (parties[0].equals("effacer")) blanchir();
      else if (parties[0].equals("image")) {
        blanchir();
        BufferedImage fond = Images.lire(geste.substring("image|".length()));
        Graphics2D g = image.createGraphics();
        if (fond != null) g.drawImage(fond, 0, 0, null);
        g.dispose();
      } else if (parties[0].equals("remplir")) remplir(lirePoints(parties[2]).get(0), Color.decode(parties[1]).getRGB());
      else {
        Graphics2D g = image.createGraphics();
        tracer(g, parties[0], Color.decode(parties[1]), lirePoints(parties[2]));
        g.dispose();
      }
      faits.add(geste);
    }
    return image;
  }

  private static List<int[]> lirePoints(String texte) {
    List<int[]> points = new ArrayList<>();
    for (String p : texte.split(" ")) {
      String[] xy = p.split(",");
      points.add(new int[] {Integer.parseInt(xy[0]), Integer.parseInt(xy[1])});
    }
    return points;
  }

  private void blanchir() {
    Graphics2D g = image.createGraphics();
    g.setColor(Color.WHITE);
    g.fillRect(0, 0, image.getWidth(), image.getHeight());
    g.dispose();
  }

  static void tracer(Graphics2D g, String outil, Color couleur, List<int[]> points) {
    boolean gomme = outil.equals("gomme");
    g.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
    g.setRenderingHint(RenderingHints.KEY_STROKE_CONTROL, RenderingHints.VALUE_STROKE_PURE);
    g.setColor(gomme ? Color.WHITE : couleur);
    g.setStroke(new BasicStroke(gomme ? GOMME : EPAISSEUR, BasicStroke.CAP_ROUND, BasicStroke.JOIN_ROUND));
    int[] a = points.get(0);
    int[] b = points.get(points.size() - 1);
    double x = Math.min(a[0], b[0]);
    double y = Math.min(a[1], b[1]);
    double l = Math.abs(a[0] - b[0]);
    double h = Math.abs(a[1] - b[1]);
    switch (outil) {
      case "rectangle": g.draw(new Rectangle2D.Double(x, y, l, h)); break;
      case "cercle": g.draw(new Ellipse2D.Double(x, y, l, h)); break;
      case "ligne": g.draw(new Line2D.Double(a[0], a[1], b[0], b[1])); break;
      default:
        Path2D trait = new Path2D.Double();
        trait.moveTo(a[0], a[1]);
        for (int[] p : points) trait.lineTo(p[0], p[1]);
        g.draw(trait);
    }
  }

  private void remplir(int[] depart, int couleur) {
    int l = image.getWidth();
    int h = image.getHeight();
    if (depart[0] < 0 || depart[1] < 0 || depart[0] >= l || depart[1] >= h) return;
    int[] o = image.getRGB(0, 0, l, h, null, 0, l);
    int voulue = o[depart[1] * l + depart[0]];
    boolean[] fait = new boolean[o.length];
    Deque<Integer> aFaire = new ArrayDeque<>();
    aFaire.push(depart[1] * l + depart[0]);
    while (!aFaire.isEmpty()) {
      int n = aFaire.pop();
      if (!dedans(o, fait, voulue, n)) continue;
      int ligne = n - n % l;
      while (n > ligne && dedans(o, fait, voulue, n - 1)) n--;
      for (; n < ligne + l && dedans(o, fait, voulue, n); n++) {
        fait[n] = true;
        o[n] = couleur;
        if (n >= l && dedans(o, fait, voulue, n - l)) aFaire.push(n - l);
        if (n + l < o.length && dedans(o, fait, voulue, n + l)) aFaire.push(n + l);
      }
    }
    image.setRGB(0, 0, l, h, o, 0, l);
  }

  private static boolean dedans(int[] o, boolean[] fait, int voulue, int n) {
    return !fait[n] && Images.proches(o[n], voulue, TOLERANCE);
  }
}
