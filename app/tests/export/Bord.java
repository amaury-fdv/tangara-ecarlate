import java.awt.Graphics2D;
import java.awt.image.BufferedImage;
import java.util.List;
import javax.swing.JTextField;
import org.mozilla.javascript.Context;
import org.mozilla.javascript.Scriptable;

/** Compare le bord d'une ZoneSaisie dans une photo du .jar avec celui d'un vrai champ. Écrit le nombre de points différents. */
public class Bord {
  private static final int LARGE = 120, HAUT = 30;

  public static void main(String[] a) throws Exception {
    Context c = Context.enter();
    c.setOptimizationLevel(-1);
    Object dessin = c.evaluateString(c.initStandardObjects(), "({ id: 1, genre: 'saisie', nom: null, x: 10, y: 10, largeur: " + LARGE + ", hauteur: " + HAUT + ", texte: '', version: 1 })", "dessin", 1, null);
    var saisie = Class.forName("tangara.Dessin$Saisie").getDeclaredConstructor(Scriptable.class);
    saisie.setAccessible(true);
    var photographier = Class.forName("tangara.Ecran").getDeclaredMethod("photographier", List.class, int.class, int.class, int.class, int.class);
    photographier.setAccessible(true);
    BufferedImage photo = (BufferedImage) photographier.invoke(null, List.of(saisie.newInstance(dessin)), 10, 10, LARGE, HAUT);

    JTextField champ = new JTextField();
    champ.setSize(LARGE, HAUT);
    BufferedImage modele = new BufferedImage(LARGE, HAUT, BufferedImage.TYPE_INT_RGB);
    Graphics2D g = modele.createGraphics();
    champ.paint(g);
    int differents = 0;
    // Les coins laissent voir le fond de l'écran.
    for (int x = 2; x < LARGE - 2; x++) if (photo.getRGB(x, 0) != modele.getRGB(x, 0)) differents++;
    for (int y = 2; y < HAUT - 2; y++) if (photo.getRGB(0, y) != modele.getRGB(0, y)) differents++;
    System.out.println("DIFFERENTS " + differents + (modele.getRGB(0, HAUT / 2) == modele.getRGB(LARGE / 2, HAUT / 2) ? " SANS BORD" : ""));
    System.exit(0);
  }
}
