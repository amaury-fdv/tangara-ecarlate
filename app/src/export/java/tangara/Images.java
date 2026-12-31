package tangara;

import java.awt.Graphics2D;
import java.awt.image.BufferedImage;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.net.URISyntaxException;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import javax.imageio.ImageIO;

/** Les images du programme : celles rangées dans le .jar, et celles qu'il a enregistrées à côté de lui. */
class Images {
  /** Début de la source d'une image qui n'est pas dans le .jar. */
  static final String FICHIER = "fichier:";
  /** Une photo prise de côté : son orientation est écrite à la fin du nom, voir imagesPourJar. */
  private static final Pattern TOURNEE = Pattern.compile("-([1-8])\\.[a-z]+$");
  private static final Map<String, BufferedImage> LUES = new ConcurrentHashMap<>();

  /** Null si l'image ne peut pas être lue : le programme continue sans elle. */
  static BufferedImage lire(String source) {
    return LUES.computeIfAbsent(source, s -> {
      try {
        BufferedImage image = s.startsWith(FICHIER) ? ImageIO.read(new File(s.substring(FICHIER.length()))) : ouvrir(s);
        if (image == null) return null;
        Matcher m = TOURNEE.matcher(s);
        return tourner(image, !s.startsWith(FICHIER) && m.find() ? Integer.parseInt(m.group(1)) : 1);
      } catch (IOException e) {
        return null;
      }
    });
  }

  private static BufferedImage ouvrir(String nom) throws IOException {
    try (InputStream entree = Images.class.getResourceAsStream("/" + nom)) {
      return entree == null ? null : ImageIO.read(entree);
    }
  }

  private static BufferedImage tourner(BufferedImage image, int orientation) {
    int l = image.getWidth();
    int h = image.getHeight();
    boolean debout = orientation > 4;
    // Copiée dans tous les cas : certaines images gardent leurs couleurs dans une forme lente à dessiner.
    BufferedImage droite = new BufferedImage(debout ? h : l, debout ? l : h, BufferedImage.TYPE_INT_ARGB);
    Graphics2D g = droite.createGraphics();
    switch (orientation) {
      case 2: g.transform(new java.awt.geom.AffineTransform(-1, 0, 0, 1, l, 0)); break;
      case 3: g.transform(new java.awt.geom.AffineTransform(-1, 0, 0, -1, l, h)); break;
      case 4: g.transform(new java.awt.geom.AffineTransform(1, 0, 0, -1, 0, h)); break;
      case 5: g.transform(new java.awt.geom.AffineTransform(0, 1, 1, 0, 0, 0)); break;
      case 6: g.transform(new java.awt.geom.AffineTransform(0, 1, -1, 0, h, 0)); break;
      case 7: g.transform(new java.awt.geom.AffineTransform(0, -1, -1, 0, h, l)); break;
      case 8: g.transform(new java.awt.geom.AffineTransform(0, -1, 1, 0, 0, l)); break;
      default:
    }
    g.drawImage(image, 0, 0, null);
    g.dispose();
    return droite;
  }

  static boolean proches(int a, int b, int tolerance) {
    return Math.abs((a >> 16 & 255) - (b >> 16 & 255)) < tolerance && Math.abs((a >> 8 & 255) - (b >> 8 & 255)) < tolerance && Math.abs((a & 255) - (b & 255)) < tolerance;
  }

  static BufferedImage enlever(BufferedImage image, int couleur) {
    int l = image.getWidth();
    int h = image.getHeight();
    int[] o = image.getRGB(0, 0, l, h, null, 0, l);
    for (int n = 0; n < o.length; n++) if (proches(o[n], couleur, 10)) o[n] &= 0xffffff;
    BufferedImage sans = new BufferedImage(l, h, BufferedImage.TYPE_INT_ARGB);
    sans.setRGB(0, 0, l, h, o, 0, l);
    return sans;
  }

  /** Où l'image est transparente : même résumé que « resumer » dans masque.ts. */
  static String resumer(BufferedImage image) {
    int l = image.getWidth();
    int h = image.getHeight();
    int[] o = image.getRGB(0, 0, l, h, null, 0, l);
    StringBuilder resume = new StringBuilder();
    String avant = null;
    for (int y = 0; y < h; y++) {
      StringBuilder longueurs = new StringBuilder();
      int debut = 0;
      boolean actuel = false;
      for (int x = 0; x < l; x++) {
        if (o[y * l + x] >>> 24 > 0 == actuel) continue;
        longueurs.append(longueurs.length() > 0 ? "," : "").append(x - debut);
        debut = x;
        actuel = !actuel;
      }
      String ligne = longueurs.toString();
      resume.append(y > 0 ? ";" : "").append(ligne.equals(avant) ? "=" : ligne);
      avant = ligne;
    }
    return resume.toString();
  }

  /** Le dossier où se trouve le .jar. */
  static File dossier() {
    try {
      return new File(Images.class.getProtectionDomain().getCodeSource().getLocation().toURI()).getAbsoluteFile().getParentFile();
    } catch (URISyntaxException | IllegalArgumentException e) {
      return new File(System.getProperty("user.dir"));
    }
  }

  /** Un nom choisi avec un BoutonFichier peut être un chemin entier. */
  static File fichier(String nom) {
    File seul = new File(nom);
    return seul.isAbsolute() ? seul : new File(dossier(), nom);
  }

  /** Une photo prise par le programme. */
  static void garder(String source, BufferedImage image) {
    LUES.put(source, image);
  }

  /** Le fichier a pu changer depuis la dernière lecture. */
  static void oublier(String source) {
    LUES.remove(source);
  }

  interface Ecriture {
    void faire(File fichier) throws IOException;
  }

  /** Écrit un fichier à côté du .jar, ou à l'endroit choisi. D'abord sous un autre nom : une coupure ne laisse rien à moitié écrit. */
  static File deposer(String nom, Ecriture ecriture) throws IOException {
    File fichier = fichier(nom);
    java.nio.file.Files.createDirectories(fichier.getAbsoluteFile().getParentFile().toPath());
    File provisoire = new File(fichier.getParentFile(), "." + fichier.getName() + ".tmp");
    try {
      ecriture.faire(provisoire);
      java.nio.file.Files.move(provisoire.toPath(), fichier.toPath(), java.nio.file.StandardCopyOption.REPLACE_EXISTING);
    } finally {
      provisoire.delete();
    }
    return fichier;
  }

  /** Écrit un dessin à côté du .jar. */
  static void enregistrer(BufferedImage image, String nom) throws IOException {
    File fichier = deposer(nom, f -> {
      if (!ImageIO.write(image, nom.toLowerCase().endsWith(".png") ? "png" : "jpg", f)) throw new IOException("format inconnu");
    });
    oublier(FICHIER + fichier.getPath());
  }
}
