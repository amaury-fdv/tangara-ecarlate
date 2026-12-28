package tangara;

import static tangara.Moteur.nombre;
import static tangara.Moteur.texte;

import java.awt.AlphaComposite;
import java.awt.BasicStroke;
import java.awt.Color;
import java.awt.Composite;
import java.awt.Font;
import java.awt.FontMetrics;
import java.awt.Graphics2D;
import java.awt.Image;
import java.awt.Shape;
import java.awt.geom.AffineTransform;
import java.awt.geom.Ellipse2D;
import java.awt.geom.Path2D;
import java.awt.geom.Rectangle2D;
import java.awt.geom.RoundRectangle2D;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import javax.imageio.ImageIO;
import org.mozilla.javascript.Context;
import org.mozilla.javascript.NativeArray;
import org.mozilla.javascript.Scriptable;
import org.mozilla.javascript.ScriptableObject;

/** Le dessin d'un objet. C'est l'équivalent de ObjetDessine dans src/interface/composants/Ecran.tsx : les deux vont ensemble. */
abstract class Dessin {
  private static final Color ENCRE = new Color(0x13232a);
  private static final Font POLICE = new Font(Font.SANS_SERIF, Font.BOLD, 18);
  private static final Map<String, Image> IMAGES = new HashMap<>();
  /** Morceaux qui tournent : la valeur qui donne l'angle, et le point autour duquel tourner. */
  private static final Map<String, String[]> MOBILES = Map.of(
      "leftArm", new String[] {"brasGauche", "leftShoulder"},
      "rightArm", new String[] {"brasDroit", "rightShoulder"},
      "tail", new String[] {"queue", "tailBasis"});

  final int id;
  final double x, y, largeur, hauteur;
  private final boolean rogne;

  private Dessin(Scriptable d) {
    id = (int) nombre(d, "id");
    x = nombre(d, "x");
    y = nombre(d, "y");
    largeur = nombre(d, "largeur");
    hauteur = nombre(d, "hauteur");
    // Absent des boutons et des cadres.
    rogne = Boolean.TRUE.equals(ScriptableObject.getProperty(d, "rogne"));
  }

  abstract void dessiner(Graphics2D g);

  /** Dessine l'objet, en cachant ce qui dépasse si l'élève a choisi sa taille. */
  void montrer(Graphics2D g) {
    if (!rogne) {
      dessiner(g);
      return;
    }
    Shape avant = g.getClip();
    g.clip(new Rectangle2D.Double(x, y, largeur, hauteur));
    dessiner(g);
    g.setClip(avant);
  }

  boolean montreMain() {
    return false;
  }

  boolean cliquable(double px, double py) {
    return px >= x && px < x + largeur && py >= y && py < y + hauteur;
  }

  static List<Dessin> lire(NativeArray scene, Scriptable squelettes) {
    List<Dessin> dessins = new ArrayList<>();
    for (Object o : scene) {
      Scriptable d = (Scriptable) o;
      switch (texte(d, "genre")) {
        case "personnage": dessins.add(new Personnage(d, (Scriptable) ScriptableObject.getProperty(squelettes, texte(d, "modele")))); break;
        case "cadre": dessins.add(new Cadre(d)); break;
        case "texte": dessins.add(new Texte(d)); break;
        case "bouton": dessins.add(new Bouton(d)); break;
        case "figure": dessins.add(new Figure(d)); break;
        case "saisie": dessins.add(new Saisie(d)); break;
        default: throw new IllegalArgumentException("Dessin inconnu : " + texte(d, "genre"));
      }
    }
    return dessins;
  }

  private static Color couleur(Scriptable d, Color sinon) {
    Object c = ScriptableObject.getProperty(d, "couleur");
    return c == null ? sinon : Color.decode(c.toString());
  }

  /** La partie de l'écran que montre la fenêtre. Son bord est celui de la fenêtre : il n'est pas dessiné. */
  static class Cadre extends Dessin {
    private final Color fond;

    Cadre(Scriptable d) {
      super(d);
      fond = Dessin.couleur(d, null);
    }

    @Override
    boolean cliquable(double px, double py) {
      return false;
    }

    @Override
    void dessiner(Graphics2D g) {
      if (fond == null) return;
      g.setColor(fond);
      g.fill(new Rectangle2D.Double(x, y, largeur, hauteur));
    }
  }

  private static class Texte extends Dessin {
    private final String[] lignes;
    private final float taille;
    private final double largeurTexte;
    private final boolean main;
    private final Color couleur;

    Texte(Scriptable d) {
      super(d);
      lignes = texte(d, "texte").split("\n", -1);
      taille = (float) nombre(d, "tailleTexte");
      largeurTexte = nombre(d, "largeurTexte");
      main = Context.toBoolean(ScriptableObject.getProperty(d, "main"));
      couleur = Dessin.couleur(d, Color.BLACK);
    }

    @Override
    boolean montreMain() {
      return main;
    }

    @Override
    void dessiner(Graphics2D g) {
      g.setColor(couleur);
      g.setFont(police(g, lignes, taille, largeurTexte));
      FontMetrics m = g.getFontMetrics();
      double ligne = taille * 1.25;
      double haut = y + (hauteur - ligne * lignes.length) / 2;
      for (int i = 0; i < lignes.length; i++) g.drawString(lignes[i], (float) x, (float) (haut + i * ligne + (ligne - m.getHeight()) / 2 + m.getAscent()));
    }
  }

  /** Un ovale, ou un polygone dont les coins vont de 0 à 1. */
  private static class Figure extends Dessin {
    private final Shape forme;
    private final Color fond;

    Figure(Scriptable d) {
      super(d);
      fond = Dessin.couleur(d, Color.WHITE);
      double l = largeur - 1;
      double h = hauteur - 1;
      Object coins = ScriptableObject.getProperty(d, "coins");
      if (coins == null) {
        forme = new Ellipse2D.Double(x + 0.5, y + 0.5, l, h);
        return;
      }
      Path2D trace = new Path2D.Double();
      for (Object o : (NativeArray) coins) {
        Scriptable coin = (Scriptable) o;
        double cx = x + 0.5 + l * Context.toNumber(coin.get(0, coin));
        double cy = y + 0.5 + h * Context.toNumber(coin.get(1, coin));
        if (trace.getCurrentPoint() == null) trace.moveTo(cx, cy);
        else trace.lineTo(cx, cy);
      }
      trace.closePath();
      forme = trace;
    }

    @Override
    boolean cliquable(double px, double py) {
      return false;
    }

    @Override
    void dessiner(Graphics2D g) {
      g.setColor(fond);
      g.fill(forme);
      g.setColor(Color.BLACK);
      g.setStroke(new BasicStroke(1, BasicStroke.CAP_ROUND, BasicStroke.JOIN_ROUND));
      g.draw(forme);
    }
  }

  /** Une case où l'on écrit. L'écran pose un vrai champ de texte à cet endroit : ici, rien à dessiner. */
  static class Saisie extends Dessin {
    final String contenu;
    final int version;

    Saisie(Scriptable d) {
      super(d);
      contenu = texte(d, "texte");
      version = (int) nombre(d, "version");
    }

    @Override
    void dessiner(Graphics2D g) {}
  }

  private static class Bouton extends Dessin {
    private final String contenu;
    private final float taille;
    private final Color fond;
    private final boolean actif;

    Bouton(Scriptable d) {
      super(d);
      contenu = texte(d, "texte");
      taille = (float) nombre(d, "tailleTexte");
      fond = Dessin.couleur(d, Color.WHITE);
      actif = Context.toBoolean(ScriptableObject.getProperty(d, "actif"));
    }

    @Override
    boolean montreMain() {
      return actif;
    }

    @Override
    boolean cliquable(double px, double py) {
      return actif && super.cliquable(px, py);
    }

    @Override
    void dessiner(Graphics2D g) {
      Composite avant = g.getComposite();
      if (!actif) g.setComposite(AlphaComposite.getInstance(AlphaComposite.SRC_OVER, 0.45f));
      Shape forme = new RoundRectangle2D.Double(x + 1, y + 1, largeur - 2, hauteur - 2, 14, 14);
      g.setColor(fond);
      g.fill(forme);
      g.setColor(ENCRE);
      g.setStroke(new BasicStroke(2));
      g.draw(forme);
      g.setColor(fond.getRed() * 0.299 + fond.getGreen() * 0.587 + fond.getBlue() * 0.114 > 140 ? Color.BLACK : Color.WHITE);
      g.setFont(police(g, new String[] {contenu}, taille, largeur - 12));
      FontMetrics m = g.getFontMetrics();
      g.drawString(contenu, (float) (x + (largeur - m.stringWidth(contenu)) / 2), (float) (y + (hauteur - m.getHeight()) / 2 + m.getAscent()));
      g.setComposite(avant);
    }
  }

  /** La police change d'un ordinateur à l'autre : si le texte dépasse la place prévue par le moteur, on la réduit. */
  private static Font police(Graphics2D g, String[] lignes, float taille, double place) {
    Font police = POLICE.deriveFont(taille);
    FontMetrics m = g.getFontMetrics(police);
    int largeur = 1;
    for (String ligne : lignes) largeur = Math.max(largeur, m.stringWidth(ligne));
    return largeur <= place || place <= 0 ? police : police.deriveFont((float) (taille * place / largeur));
  }

  private static class Personnage extends Dessin {
    private final List<Image> images = new ArrayList<>();
    private final List<AffineTransform> places = new ArrayList<>();

    Personnage(Scriptable d, Scriptable squelette) {
      super(d);
      Scriptable points = (Scriptable) ScriptableObject.getProperty(squelette, "points");
      for (Object o : (NativeArray) ScriptableObject.getProperty(squelette, "elements")) {
        Scriptable e = (Scriptable) o;
        String nom = texte(e, "nom");
        Image image = image(texte(d, "modele") + "/" + texte(e, "image"));
        AffineTransform place = AffineTransform.getTranslateInstance(x + nombre(d, "margeGauche"), y + nombre(d, "margeHaut"));
        String[] mobile = MOBILES.get(nom);
        if (mobile != null) {
          Scriptable pivot = (Scriptable) ScriptableObject.getProperty(points, mobile[1]);
          place.rotate(Math.toRadians(nombre(d, mobile[0])), Context.toNumber(pivot.get(0, pivot)), Context.toNumber(pivot.get(1, pivot)));
        } else if (nom.equals("chest")) place.translate(0, nombre(d, "torse"));
        place.translate(nombre(e, "x"), nombre(e, "y"));
        place.scale(nombre(e, "largeur") / image.getWidth(null), nombre(e, "hauteur") / image.getHeight(null));
        images.add(image);
        places.add(place);
      }
    }

    /** Un personnage laisse passer les clics, comme dans Tangara. */
    @Override
    boolean cliquable(double px, double py) {
      return false;
    }

    @Override
    void dessiner(Graphics2D g) {
      for (int i = 0; i < images.size(); i++) g.drawImage(images.get(i), places.get(i), null);
    }

    private static Image image(String nom) {
      return IMAGES.computeIfAbsent(nom, cle -> {
        try {
          return ImageIO.read(Dessin.class.getResource("/personnages/" + cle));
        } catch (IOException e) {
          throw new UncheckedIOException(e);
        }
      });
    }
  }
}
