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
import java.awt.geom.Line2D;
import java.awt.geom.Path2D;
import java.awt.geom.Rectangle2D;
import java.awt.geom.RoundRectangle2D;
import java.awt.image.BufferedImage;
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

  /** Pour l'objet Photo, qui ne voit pas les vrais champs posés par l'écran. */
  void photographier(Graphics2D g) {
    montrer(g);
  }

  /** Une case blanche à bord fin, comme les vrais champs. */
  void peindreCase(Graphics2D g, String contenu, double marge) {
    g.setColor(Color.WHITE);
    g.fill(new Rectangle2D.Double(x, y, largeur, hauteur));
    g.setColor(Color.GRAY);
    g.setStroke(new BasicStroke(1));
    g.draw(new Rectangle2D.Double(x + 0.5, y + 0.5, largeur - 1, hauteur - 1));
    Shape avant = g.getClip();
    g.clip(new Rectangle2D.Double(x, y, largeur, hauteur));
    g.setColor(Color.BLACK);
    g.setFont(POLICE.deriveFont(Font.PLAIN, (float) Math.max(8, Math.min(40, hauteur * 0.55))));
    FontMetrics m = g.getFontMetrics();
    g.drawString(contenu, (float) (x + marge), (float) (y + (hauteur - m.getHeight()) / 2 + m.getAscent()));
    g.setClip(avant);
  }

  boolean montreMain() {
    return false;
  }

  /** L'objet suit la souris tant que le bouton est appuyé, au lieu d'attendre un clic. */
  boolean suitSouris() {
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
        case "image": dessins.add(new Photo(d)); break;
        case "video": dessins.add(new Film(d)); break;
        case "dessin": dessins.add(new Papier(d)); break;
        case "saisie": dessins.add(new Saisie(d)); break;
        case "couleurs": dessins.add(new Couleurs(d)); break;
        case "onde": dessins.add(new Onde(d)); break;
        case "courbe": dessins.add(new Courbe(d)); break;
        case "tableau": dessins.add(new Grille(d)); break;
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

  /** L'image d'un objet, ou null : { source, largeur, hauteur }. */
  private static BufferedImage image(Scriptable d, String cle) {
    Object fichier = ScriptableObject.getProperty(d, cle);
    return fichier instanceof Scriptable ? Images.lire(texte((Scriptable) fichier, "source")) : null;
  }

  static class Photo extends Dessin {
    private static final Map<String, BufferedImage> SANS_COULEUR = new HashMap<>();
    private final BufferedImage image;
    private final Color fond;
    private final float visible;
    private final boolean encadre;
    private final boolean masque;
    private final Shape zone;
    private final Scriptable repere;
    /** « clic », « prise », ou null si la souris ne fait rien. */
    private final Object souris;

    Photo(Scriptable d) {
      super(d);
      Object enlevee = ScriptableObject.getProperty(d, "couleurTransparente");
      Color choisie = Dessin.couleur(d, null);
      fond = choisie != null && enlevee != null && Color.decode(enlevee.toString()).equals(choisie) ? null : choisie;
      visible = (float) (1 - nombre(d, "transparence") / 100);
      encadre = Context.toBoolean(ScriptableObject.getProperty(d, "encadre"));
      masque = Context.toBoolean(ScriptableObject.getProperty(d, "masque"));
      souris = ScriptableObject.getProperty(d, "souris");
      Object r = ScriptableObject.getProperty(d, "repere");
      repere = r instanceof Scriptable && r != Scriptable.NOT_FOUND ? (Scriptable) r : null;
      Object z = ScriptableObject.getProperty(d, "zone");
      zone = z instanceof Scriptable ? contour((Scriptable) z) : null;
      BufferedImage entiere = image(d, "fichier");
      if (entiere == null || enlevee == null) image = entiere;
      else image = SANS_COULEUR.computeIfAbsent(System.identityHashCode(entiere) + enlevee.toString(), c -> Images.enlever(entiere, Color.decode(enlevee.toString()).getRGB()));
    }

    @Override
    boolean cliquable(double px, double py) {
      return souris != null && px >= x && px < x + largeur && py >= y && py < y + hauteur;
    }

    @Override
    boolean montreMain() {
      return true;
    }

    @Override
    boolean suitSouris() {
      return true;
    }

    private Shape contour(Scriptable z) {
      double gauche = x + nombre(z, "x");
      double haut = y + nombre(z, "y");
      double l = Math.max(1, nombre(z, "largeur"));
      double h = Math.max(1, nombre(z, "hauteur"));
      return texte(z, "forme").equals("ovale") ? new java.awt.geom.Ellipse2D.Double(gauche, haut, l, h) : new Rectangle2D.Double(gauche, haut, l, h);
    }

    /** Les endroits qui ne sont pas transparents, tout en rouge. */
    private static BufferedImage rougir(BufferedImage image) {
      BufferedImage rouge = new BufferedImage(image.getWidth(), image.getHeight(), BufferedImage.TYPE_INT_ARGB);
      Graphics2D g = rouge.createGraphics();
      g.drawImage(image, 0, 0, null);
      g.setComposite(AlphaComposite.SrcIn);
      g.setColor(Color.RED);
      g.fillRect(0, 0, rouge.getWidth(), rouge.getHeight());
      g.dispose();
      return rouge;
    }

    @Override
    void dessiner(Graphics2D g) {
      Shape avant = g.getClip();
      Composite melange = g.getComposite();
      Rectangle2D place = new Rectangle2D.Double(x, y, largeur, hauteur);
      g.clip(place);
      g.setComposite(AlphaComposite.getInstance(AlphaComposite.SRC_OVER, visible));
      if (fond != null) {
        g.setColor(fond);
        g.fill(place);
      }
      if (image != null) g.drawImage(masque ? rougir(image) : image, (int) x, (int) y, null);
      g.setComposite(melange);
      g.setClip(avant);
      if (zone != null) {
        g.setColor(Color.RED);
        g.setStroke(new BasicStroke(1));
        g.draw(zone);
      }
      if (repere != null) {
        double cx = x + nombre(repere, "x");
        double cy = y + nombre(repere, "y");
        g.setColor(Color.RED);
        g.setStroke(new BasicStroke(1));
        g.draw(new Line2D.Double(cx - 5, cy - 5, cx + 5, cy + 5));
        g.draw(new Line2D.Double(cx - 5, cy + 5, cx + 5, cy - 5));
      }
      if (!encadre) return;
      g.setColor(Color.BLACK);
      g.setStroke(new BasicStroke(1));
      g.draw(new Rectangle2D.Double(x + 0.5, y + 0.5, largeur - 1, hauteur - 1));
    }
  }

  /** Une vidéo. Le moteur dit où elle en est, puis l'écran la fait avancer seul : voir « suivre » dans video.ts. */
  static class Film extends Dessin {
    final Videos.Bande bande;
    final double moment;
    final double vitesse;
    final boolean marche;
    private final boolean boucle;
    private final double duree;
    private final long recu = System.nanoTime();

    Film(Scriptable d) {
      super(d);
      Object video = ScriptableObject.getProperty(d, "video");
      bande = video instanceof Scriptable ? Videos.bande(texte((Scriptable) video, "source")) : null;
      duree = video instanceof Scriptable ? nombre((Scriptable) video, "duree") : 1;
      moment = nombre(d, "moment");
      vitesse = nombre(d, "vitesse");
      marche = Context.toBoolean(ScriptableObject.getProperty(d, "marche"));
      boucle = Context.toBoolean(ScriptableObject.getProperty(d, "boucle"));
    }

    private double lieu() {
      double place = moment + (marche ? (System.nanoTime() - recu) / 1e6 * vitesse : 0);
      return boucle ? (place % duree + duree) % duree : Math.max(0, Math.min(duree, place));
    }

    @Override
    boolean cliquable(double px, double py) {
      return false;
    }

    @Override
    void photographier(Graphics2D g) {
      peindre(g, moment);
    }

    @Override
    void dessiner(Graphics2D g) {
      peindre(g, lieu());
    }

    /** L'image entière, au milieu, sur un fond noir. */
    private void peindre(Graphics2D g, double moment) {
      g.setColor(Color.BLACK);
      g.fill(new Rectangle2D.Double(x, y, largeur, hauteur));
      BufferedImage image = bande == null ? null : bande.image(moment);
      if (image == null) return;
      double k = Math.min(largeur / image.getWidth(), hauteur / image.getHeight());
      AffineTransform place = AffineTransform.getTranslateInstance(x + (largeur - image.getWidth() * k) / 2, y + (hauteur - image.getHeight() * k) / 2);
      place.scale(k, k);
      g.drawImage(image, place, null);
    }
  }

  /** Une feuille où l'on dessine à la souris. */
  static class Papier extends Dessin {
    /** Une feuille déjà peinte n'est pas recommencée à chaque image. */
    private static final Map<Integer, Feuille> FEUILLES = new HashMap<>();
    final String outil;
    final Color couleur;
    private final BufferedImage feuille;

    Papier(Scriptable d) {
      super(d);
      outil = texte(d, "outil");
      couleur = Dessin.couleur(d, Color.BLACK);
      BufferedImage peinte = FEUILLES.computeIfAbsent(id, n -> new Feuille()).peindre((int) largeur, (int) hauteur, Moteur.textes(d, "gestes"));
      // Une copie : la feuille continue d'être peinte dans un autre fil.
      feuille = new BufferedImage(peinte.getWidth(), peinte.getHeight(), BufferedImage.TYPE_INT_RGB);
      peinte.copyData(feuille.getRaster());
    }

    @Override
    void dessiner(Graphics2D g) {
      g.drawImage(feuille, (int) x, (int) y, null);
      g.setColor(Color.BLACK);
      g.setStroke(new BasicStroke(1));
      g.draw(new Rectangle2D.Double(x - 0.5, y - 0.5, largeur + 1, hauteur + 1));
    }

    /** Montre le geste que l'élève est en train de faire. */
    void montrerGeste(Graphics2D g, List<int[]> points) {
      if (outil.equals("remplir")) return;
      Graphics2D feuille = (Graphics2D) g.create();
      feuille.clip(new Rectangle2D.Double(x, y, largeur, hauteur));
      feuille.translate(x, y);
      Feuille.tracer(feuille, outil, couleur, points);
      feuille.dispose();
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
    void photographier(Graphics2D g) {
      peindreCase(g, contenu, 10);
    }

    @Override
    void dessiner(Graphics2D g) {}
  }

  /** Une liste de couleurs. L'écran pose une vraie liste à cet endroit : ici, rien à dessiner. */
  static class Couleurs extends Dessin {
    final String choisie;
    /** Le nom de chaque couleur, dans l'ordre de la liste. */
    final Map<String, Color> couleurs = new java.util.LinkedHashMap<>();

    Couleurs(Scriptable d) {
      super(d);
      choisie = texte(d, "choisie");
      for (Object c : (NativeArray) ScriptableObject.getProperty(d, "couleurs")) couleurs.put(texte((Scriptable) c, "nom"), Color.decode(texte((Scriptable) c, "couleur")));
    }

    @Override
    void photographier(Graphics2D g) {
      peindreCase(g, choisie, 36);
      g.setColor(couleurs.getOrDefault(choisie, Color.BLACK));
      g.fill(new Rectangle2D.Double(x + 12, y + hauteur / 2 - 8, 16, 16));
    }

    @Override
    void dessiner(Graphics2D g) {}
  }

  /** La forme d'un son : pour chaque colonne de pixels, du plus bas au plus haut. */
  private static class Onde extends Dessin {
    private final double zoom;
    private final double curseur;
    private final double lecture;
    private final double debut;
    private final double fin;
    /** Null si le son ne peut pas être lu. */
    private final Sons.Contenu son;

    Onde(Scriptable d) {
      super(d);
      zoom = nombre(d, "zoom");
      curseur = place(d, "curseur");
      lecture = place(d, "lecture");
      Object s = ScriptableObject.getProperty(d, "son");
      boolean plein = s instanceof Scriptable;
      debut = plein ? nombre((Scriptable) s, "debut") : 0;
      fin = plein ? nombre((Scriptable) s, "fin") : 0;
      son = plein ? Sons.lire(texte((Scriptable) s, "source")) : null;
    }

    private static double place(Scriptable d, String cle) {
      return ScriptableObject.getProperty(d, cle) == null ? -1 : nombre(d, cle);
    }

    @Override
    boolean suitSouris() {
      return true;
    }

    @Override
    void dessiner(Graphics2D g) {
      Shape avant = g.getClip();
      Rectangle2D fond = new Rectangle2D.Double(x, y, largeur, hauteur);
      g.clip(fond);
      g.setColor(Color.BLACK);
      g.fill(fond);
      g.setColor(Color.GREEN);
      if (son != null) tracer(g);
      if (lecture >= 0) {
        g.setColor(Color.RED);
        g.fill(new Rectangle2D.Double(x + lecture, y, 2, hauteur));
      }
      if (curseur >= 0) {
        g.setColor(Color.WHITE);
        g.fill(new Rectangle2D.Double(x + curseur, y, 1, hauteur));
      }
      g.setClip(avant);
    }

    private void tracer(Graphics2D g) {
      // Une seule forme, le haut puis le bas : des colonnes séparées laisseraient des rayures.
      List<double[]> bords = new ArrayList<>();
      int pas = son.format.getFrameSize();
      int dernier = son.place(fin);
      for (int colonne = 0; colonne < largeur; colonne++) {
        int de = son.place(debut + colonne * 1000 / zoom);
        if (de >= dernier) break;
        // Une mesure de plus, pour que les colonnes se touchent.
        int a = Math.min(dernier - pas, Math.max(de, son.place(debut + (colonne + 1) * 1000 / zoom)));
        int bas = Short.MAX_VALUE;
        int haut = Short.MIN_VALUE;
        for (int n = de; n <= a; n += pas) {
          int mesure = son.mesure(n);
          bas = Math.min(bas, mesure);
          haut = Math.max(haut, mesure);
        }
        bords.add(new double[] {y + hauteurDe(haut), y + hauteurDe(bas) + 1});
      }
      if (bords.isEmpty()) return;
      Path2D forme = new Path2D.Double();
      forme.moveTo(x, bords.get(0)[0]);
      for (int i = 0; i < bords.size(); i++) forme.lineTo(x + i + 0.5, bords.get(i)[0]);
      for (int i = bords.size() - 1; i >= 0; i--) forme.lineTo(x + i + 0.5, bords.get(i)[1]);
      forme.lineTo(x, bords.get(0)[1]);
      forme.closePath();
      g.fill(forme);
    }

    private double hauteurDe(int mesure) {
      return (32767 - mesure) * (hauteur - 1) / 65535;
    }
  }

  /** Des traits et des ronds déjà placés par le moteur. */
  private static class Courbe extends Dessin {
    private final boolean axes;
    private final Map<Shape, Color> traits = new java.util.LinkedHashMap<>();
    private final Map<Shape, Color> ronds = new java.util.LinkedHashMap<>();

    Courbe(Scriptable d) {
      super(d);
      axes = Context.toBoolean(ScriptableObject.getProperty(d, "axes"));
      double rayon = nombre(d, "rayon");
      for (Object o : (NativeArray) ScriptableObject.getProperty(d, "traits")) {
        Path2D trace = new Path2D.Double();
        for (String point : texte((Scriptable) o, "points").split(" ")) {
          String[] p = point.split(",");
          double px = x + Double.parseDouble(p[0]);
          double py = y + Double.parseDouble(p[1]);
          if (trace.getCurrentPoint() == null) trace.moveTo(px, py);
          else trace.lineTo(px, py);
        }
        traits.put(trace, Dessin.couleur((Scriptable) o, Color.RED));
      }
      // Un tracé pour chaque rond : deux ronds au même endroit resteraient sinon une seule clé.
      for (Object o : (NativeArray) ScriptableObject.getProperty(d, "ronds")) {
        Scriptable r = (Scriptable) o;
        ronds.put(new Path2D.Double(new Ellipse2D.Double(x + nombre(r, "x") - rayon, y + nombre(r, "y") - rayon, 2 * rayon, 2 * rayon)), Dessin.couleur(r, Color.RED));
      }
    }

    @Override
    boolean cliquable(double px, double py) {
      return false;
    }

    @Override
    void dessiner(Graphics2D g) {
      if (axes) {
        g.setColor(Color.BLACK);
        g.setStroke(new BasicStroke(1));
        g.draw(new Line2D.Double(x + largeur / 2, y, x + largeur / 2, y + hauteur));
        g.draw(new Line2D.Double(x, y + hauteur / 2, x + largeur, y + hauteur / 2));
      }
      g.setStroke(new BasicStroke(2, BasicStroke.CAP_ROUND, BasicStroke.JOIN_ROUND));
      traits.forEach((trace, couleur) -> {
        g.setColor(couleur);
        g.draw(trace);
      });
      ronds.forEach((rond, couleur) -> {
        g.setColor(couleur);
        g.fill(rond);
      });
    }
  }

  /** Des textes en lignes et en colonnes, sur fond blanc. */
  static class Grille extends Dessin {
    private static final Color FOND_TITRES = new Color(0xdbe7eb);
    private static final int MARGE = 8;
    /** De combien l'élève a fait descendre chaque tableau avec la molette. */
    private static final Map<Integer, Double> DESCENTES = new HashMap<>();
    private final List<String> titres;
    private final List<List<String>> lignes = new ArrayList<>();
    private final double[] colonnes;
    private final double hauteurLigne;
    private final float taille;
    private final Color couleur;
    private final Color trait;

    Grille(Scriptable d) {
      super(d);
      titres = ScriptableObject.getProperty(d, "titres") == null ? null : Moteur.textes(d, "titres");
      for (Object ligne : (NativeArray) ScriptableObject.getProperty(d, "lignes")) {
        List<String> textes = new ArrayList<>();
        for (Object texte : (NativeArray) ligne) textes.add(texte.toString());
        lignes.add(textes);
      }
      NativeArray largeurs = (NativeArray) ScriptableObject.getProperty(d, "colonnes");
      colonnes = new double[largeurs.size()];
      for (int i = 0; i < colonnes.length; i++) colonnes[i] = Context.toNumber(largeurs.get(i));
      hauteurLigne = nombre(d, "hauteurLigne");
      taille = (float) nombre(d, "tailleTexte");
      couleur = Dessin.couleur(d, Color.BLACK);
      Object grille = ScriptableObject.getProperty(d, "grille");
      trait = grille == null ? null : Color.decode(grille.toString());
    }

    private double descente() {
      double cachee = (lignes.size() + (titres == null ? 0 : 1)) * hauteurLigne - hauteur;
      return Math.max(0, Math.min(cachee, DESCENTES.getOrDefault(id, 0.0)));
    }

    /** Renvoie faux si toutes les lignes se voient déjà. */
    boolean defiler(double distance) {
      double avant = descente();
      DESCENTES.put(id, avant + distance);
      DESCENTES.put(id, descente());
      return descente() != avant;
    }

    @Override
    void montrer(Graphics2D g) {
      super.montrer(g);
      // Le bord est autour de l'objet, donc hors de la partie découpée.
      g.setColor(ENCRE);
      g.setStroke(new BasicStroke(1));
      g.draw(new Rectangle2D.Double(x - 0.5, y - 0.5, largeur + 1, hauteur + 1));
    }

    @Override
    void dessiner(Graphics2D g) {
      g.setColor(Color.WHITE);
      g.fill(new Rectangle2D.Double(x, y, largeur, hauteur));
      double haut = y + (titres == null ? 0 : hauteurLigne) - descente();
      Font police = POLICE.deriveFont(taille);
      for (int i = 0; i < lignes.size(); i++) {
        double place = haut + i * hauteurLigne;
        if (place + hauteurLigne > y && place < y + hauteur) rangee(g, police, lignes.get(i), place);
      }
      if (titres == null) return;
      g.setColor(FOND_TITRES);
      g.fill(new Rectangle2D.Double(x, y, largeur, hauteurLigne));
      rangee(g, police, titres, y);
    }

    private void rangee(Graphics2D g, Font police, List<String> textes, double haut) {
      g.setFont(police);
      FontMetrics m = g.getFontMetrics();
      g.setStroke(new BasicStroke(1));
      double gauche = x;
      for (int i = 0; i < colonnes.length; i++) {
        g.setColor(couleur);
        g.drawString(couper(textes.get(i), m, colonnes[i] - 2 * MARGE), (float) (gauche + MARGE), (float) (haut + (hauteurLigne - m.getHeight()) / 2 + m.getAscent()));
        gauche += colonnes[i];
        if (trait == null) continue;
        g.setColor(trait);
        g.draw(new Line2D.Double(gauche - 0.5, haut, gauche - 0.5, haut + hauteurLigne));
      }
      if (trait != null) g.draw(new Line2D.Double(x, haut + hauteurLigne - 0.5, x + largeur, haut + hauteurLigne - 0.5));
    }

    private static String couper(String texte, FontMetrics m, double place) {
      if (m.stringWidth(texte) <= place) return texte;
      int garde = texte.length();
      while (garde > 0 && m.stringWidth(texte.substring(0, garde) + "…") > place) garde--;
      return texte.substring(0, garde) + "…";
    }
  }

  private static class Bouton extends Dessin {
    private final String contenu;
    private final float taille;
    private final Color fond;
    private final boolean actif;
    private final BufferedImage image;

    Bouton(Scriptable d) {
      super(d);
      contenu = texte(d, "texte");
      taille = (float) nombre(d, "tailleTexte");
      fond = Dessin.couleur(d, Color.WHITE);
      actif = Context.toBoolean(ScriptableObject.getProperty(d, "actif"));
      image = image(d, "image");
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
      int placeImage = image == null ? 0 : image.getWidth();
      g.setFont(police(g, new String[] {contenu}, taille, largeur - 12 - placeImage));
      FontMetrics m = g.getFontMetrics();
      double gauche = x + (largeur - placeImage - m.stringWidth(contenu)) / 2;
      if (image != null) {
        Shape decoupe = g.getClip();
        g.clip(forme);
        g.drawImage(image, (int) gauche, (int) (y + (hauteur - image.getHeight()) / 2), null);
        g.setClip(decoupe);
      }
      g.drawString(contenu, (float) (gauche + placeImage), (float) (y + (hauteur - m.getHeight()) / 2 + m.getAscent()));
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
