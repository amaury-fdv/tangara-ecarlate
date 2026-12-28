package tangara;

import java.awt.Color;
import java.awt.Component;
import java.awt.Cursor;
import java.awt.Graphics;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.event.FocusAdapter;
import java.awt.event.FocusEvent;
import java.awt.event.KeyAdapter;
import java.awt.event.KeyEvent;
import java.awt.event.MouseAdapter;
import java.awt.event.MouseEvent;
import java.awt.geom.Rectangle2D;
import java.awt.image.BufferedImage;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import javax.swing.BorderFactory;
import javax.swing.DefaultListCellRenderer;
import javax.swing.ImageIcon;
import javax.swing.JComboBox;
import javax.swing.JComponent;
import javax.swing.JList;
import javax.swing.JPanel;
import javax.swing.JTextField;
import javax.swing.event.DocumentEvent;
import javax.swing.event.DocumentListener;
import javax.swing.plaf.basic.BasicComboBoxUI;

/** L'écran de Tangara, de 640 sur 480, ou la partie choisie par un Cadre. Il est agrandi pour remplir la fenêtre. */
class Ecran extends JPanel {
  static final int LARGEUR = 640;
  static final int HAUTEUR = 480;
  private static final Color CIEL = new Color(0xe6f5f8);
  private static final Color SOL = new Color(0x9cc7d5);
  /** Le numéro de sa Fenêtre, ou 0 pour l'écran du programme. */
  private final int fenetre;
  private List<Dessin> dessins = List.of();
  private final Map<Integer, JTextField> cases = new HashMap<>();
  private final Map<Integer, JComboBox<String>> listes = new HashMap<>();
  private final Set<String> touches = new HashSet<>();
  private boolean ecritParLeProgramme;
  /** Numéro de la feuille où un geste est commencé, ou 0. */
  private int papier;
  private final List<int[]> geste = new ArrayList<>();
  private Moteur moteur;
  private boolean micro;
  private final java.awt.Rectangle signeMicro = new java.awt.Rectangle();
  /** Fait avancer les vidéos entre deux images du moteur. */
  private final javax.swing.Timer films = new javax.swing.Timer(33, e -> repaint());
  private Rectangle2D partie = new Rectangle2D.Double(0, 0, LARGEUR, HAUTEUR);

  Ecran(int fenetre) {
    super(null);
    this.fenetre = fenetre;
    setFocusable(true);
    setBackground(new Color(0x11191d));
    MouseAdapter souris = new MouseAdapter() {
      private Dessin enfonce;

      @Override
      public void mousePressed(MouseEvent e) {
        requestFocusInWindow();
        if (surMicro(e)) {
          enfonce = null;
          moteur.fermerMicro("");
          return;
        }
        enfonce = sous(e);
        if (enfonce != null && enfonce.suitSouris()) {
          if (e.getButton() == MouseEvent.BUTTON1) signaler("appui", e);
          else enfonce = null;
          return;
        }
        if (!(enfonce instanceof Dessin.Papier) || e.getButton() != MouseEvent.BUTTON1) return;
        papier = enfonce.id;
        geste.clear();
        geste.add(lieu(e, enfonce));
        repaint();
      }

      private void signaler(String etape, MouseEvent e) {
        double[] p = position(e);
        if (moteur != null) moteur.souris(enfonce.id, etape, p[0], p[1]);
      }

      /** Comme dans Tangara, un clic compte si on relâche sur le même objet. */
      @Override
      public void mouseReleased(MouseEvent e) {
        if (enfonce != null && enfonce.suitSouris()) {
          if (e.getButton() != MouseEvent.BUTTON1) return;
          signaler("fin", e);
          enfonce = null;
          return;
        }
        if (papier != 0) {
          finirGeste();
          enfonce = null;
          return;
        }
        Dessin d = sous(e);
        if (d != null && enfonce != null && d.id == enfonce.id && moteur != null) moteur.cliquer(d.id);
        enfonce = null;
      }

      @Override
      public void mouseDragged(MouseEvent e) {
        if (enfonce != null && enfonce.suitSouris()) {
          signaler("glisse", e);
          return;
        }
        Dessin.Papier p = papier();
        if (p == null || geste.isEmpty()) return;
        // Une forme ne garde que son dernier coin. Un trait trop long est coupé en deux.
        if (!p.outil.equals("crayon") && !p.outil.equals("gomme")) while (geste.size() > 1) geste.remove(1);
        geste.add(lieu(e, p));
        if (geste.size() >= 2000) {
          int feuille = papier;
          finirGeste();
          papier = feuille;
          geste.add(lieu(e, p));
        }
        repaint();
      }

      @Override
      public void mouseMoved(MouseEvent e) {
        Dessin d = sous(e);
        setCursor(Cursor.getPredefinedCursor(surMicro(e) || d != null && d.montreMain() ? Cursor.HAND_CURSOR : Cursor.DEFAULT_CURSOR));
      }
    };
    addKeyListener(new KeyAdapter() {
      @Override
      public void keyPressed(KeyEvent e) {
        taper(e, true);
      }

      @Override
      public void keyReleased(KeyEvent e) {
        taper(e, false);
      }
    });
    addFocusListener(new FocusAdapter() {
      @Override
      public void focusLost(FocusEvent e) {
        relacher();
      }
    });
    addMouseListener(souris);
    addMouseMotionListener(souris);
    addMouseWheelListener(e -> {
      Dessin d = sous(e);
      if (d instanceof Dessin.Grille && ((Dessin.Grille) d).defiler(e.getPreciseWheelRotation() * 30)) repaint();
    });
  }

  void demarrer(Moteur moteur) {
    this.moteur = moteur;
    requestFocusInWindow();
  }

  /** La feuille sur laquelle l'élève dessine en ce moment, ou null. */
  private Dessin.Papier papier() {
    for (Dessin d : dessins) if (d.id == papier && d instanceof Dessin.Papier) return (Dessin.Papier) d;
    return null;
  }

  private void finirGeste() {
    List<String> points = new ArrayList<>();
    for (int[] p : geste) points.add(p[0] + "," + p[1]);
    if (moteur != null && !points.isEmpty()) moteur.tracer(papier, String.join(" ", points));
    papier = 0;
    geste.clear();
  }

  private int[] lieu(MouseEvent e, Dessin d) {
    double[] p = position(e);
    return new int[] {(int) Math.round(p[0] - d.x), (int) Math.round(p[1] - d.y)};
  }

  Moteur moteur() {
    return moteur;
  }

  /** Le nom qu'un élève donne à cette touche, comme nomDeTouche dans Ecran.tsx. Null si aucun programme ne peut l'écouter. */
  private static String nomDeTouche(KeyEvent e) {
    switch (e.getKeyCode()) {
      case KeyEvent.VK_LEFT: case KeyEvent.VK_KP_LEFT: return "gauche";
      case KeyEvent.VK_RIGHT: case KeyEvent.VK_KP_RIGHT: return "droite";
      case KeyEvent.VK_UP: case KeyEvent.VK_KP_UP: return "haut";
      case KeyEvent.VK_DOWN: case KeyEvent.VK_KP_DOWN: return "bas";
      case KeyEvent.VK_SPACE: return "espace";
      case KeyEvent.VK_ENTER: return "entrée";
      default:
        char c = e.getKeyChar();
        return c == KeyEvent.CHAR_UNDEFINED || Character.isISOControl(c) ? null : String.valueOf(Character.toLowerCase(c));
    }
  }

  private void taper(KeyEvent e, boolean appuyee) {
    String nom = nomDeTouche(e);
    if (nom == null || moteur == null || (appuyee ? !touches.add(nom) : !touches.remove(nom))) return;
    moteur.touche(nom, appuyee, fenetre);
  }

  private void relacher() {
    for (String nom : touches) moteur.touche(nom, false, fenetre);
    touches.clear();
  }

  private static JTextField champ(Dessin.Saisie s) {
    return new JTextField(s.contenu);
  }

  private static JComboBox<String> liste(Dessin.Couleurs c) {
    JComboBox<String> liste = new JComboBox<>(c.couleurs.keySet().toArray(new String[0]));
    // La liste du Mac garde toujours la même hauteur : celle-ci remplit la place demandée.
    liste.setUI(new BasicComboBoxUI());
    liste.setBackground(Color.WHITE);
    liste.setBorder(BorderFactory.createLineBorder(new Color(0x13232a), 2));
    liste.setMaximumRowCount(c.couleurs.size());
    liste.setRenderer(new Pastilles(c.couleurs));
    liste.setSelectedItem(c.choisie);
    return liste;
  }

  private static void ecrireEn(JComponent champ, Dessin d, double k) {
    champ.setFont(champ.getFont().deriveFont((float) (Math.max(8, Math.min(40, d.hauteur * 0.55)) * k)));
  }

  /** Pour l'objet Photo : un champ neuf, pareil à celui de l'écran, dessiné sans être posé. */
  static void peindreChamp(Graphics2D g, Dessin d) {
    JComponent champ = d instanceof Dessin.Couleurs ? liste((Dessin.Couleurs) d) : champ((Dessin.Saisie) d);
    ecrireEn(champ, d, 1);
    champ.setSize((int) Math.round(d.largeur), (int) Math.round(d.hauteur));
    champ.doLayout();
    Graphics2D ici = (Graphics2D) g.create();
    ici.translate(Math.round(d.x), Math.round(d.y));
    ici.clipRect(0, 0, champ.getWidth(), champ.getHeight());
    // Le trait d'un champ tombe pile sur les points de l'écran. Sinon son bord gris pâlit, ou disparaît.
    ici.setRenderingHint(RenderingHints.KEY_STROKE_CONTROL, RenderingHints.VALUE_STROKE_NORMALIZE);
    champ.paint(ici);
    ici.dispose();
  }

  /** Pose un vrai champ de texte sur chaque ZoneSaisie. */
  private void poserCases() {
    Map<Integer, JTextField> avant = new HashMap<>(cases);
    cases.clear();
    for (Dessin d : dessins) {
      if (!(d instanceof Dessin.Saisie)) continue;
      Dessin.Saisie s = (Dessin.Saisie) d;
      JTextField champ = avant.remove(d.id);
      if (champ == null) {
        champ = champ(s);
        champ.putClientProperty("version", s.version);
        JTextField nouveau = champ;
        champ.addActionListener(e -> moteur.saisir(d.id, nouveau.getText(), true));
        champ.getDocument().addDocumentListener(new DocumentListener() {
          @Override
          public void insertUpdate(DocumentEvent e) {
            if (!ecritParLeProgramme) moteur.saisir(d.id, nouveau.getText(), false);
          }

          @Override
          public void removeUpdate(DocumentEvent e) {
            insertUpdate(e);
          }

          @Override
          public void changedUpdate(DocumentEvent e) {}
        });
        add(champ);
      } else if (!champ.getClientProperty("version").equals(s.version)) {
        // Le programme a écrit dans la case.
        champ.putClientProperty("version", s.version);
        ecritParLeProgramme = true;
        champ.setText(s.contenu);
        ecritParLeProgramme = false;
      }
      cases.put(d.id, champ);
    }
    for (JTextField champ : avant.values()) remove(champ);
  }

  /** Pose une vraie liste sur chaque BoutonCouleur. */
  private void poserListes() {
    Map<Integer, JComboBox<String>> avant = new HashMap<>(listes);
    listes.clear();
    for (Dessin d : dessins) {
      if (!(d instanceof Dessin.Couleurs)) continue;
      Dessin.Couleurs c = (Dessin.Couleurs) d;
      JComboBox<String> liste = avant.remove(d.id);
      if (liste == null) {
        JComboBox<String> nouvelle = liste(c);
        nouvelle.addActionListener(e -> {
          if (!ecritParLeProgramme) moteur.saisir(d.id, (String) nouvelle.getSelectedItem(), true);
        });
        add(nouvelle);
        liste = nouvelle;
      } else if (!liste.isPopupVisible() && !c.choisie.equals(liste.getSelectedItem())) {
        ecritParLeProgramme = true;
        liste.setSelectedItem(c.choisie);
        ecritParLeProgramme = false;
      }
      listes.put(d.id, liste);
    }
    for (JComboBox<String> liste : avant.values()) remove(liste);
    doLayout();
  }

  /** Le nom de chaque couleur, avec un petit carré de cette couleur. */
  private static class Pastilles extends DefaultListCellRenderer {
    private final Map<String, Color> couleurs;

    Pastilles(Map<String, Color> couleurs) {
      this.couleurs = couleurs;
    }

    @Override
    public Component getListCellRendererComponent(JList<?> liste, Object nom, int rang, boolean choisi, boolean actif) {
      super.getListCellRendererComponent(liste, nom, rang, choisi, actif);
      int cote = Math.max(10, getFont().getSize());
      BufferedImage carre = new BufferedImage(cote, cote, BufferedImage.TYPE_INT_RGB);
      Graphics2D g = carre.createGraphics();
      g.setColor(couleurs.getOrDefault(String.valueOf(nom), Color.BLACK));
      g.fillRect(1, 1, cote - 2, cote - 2);
      g.dispose();
      setIcon(new ImageIcon(carre));
      return this;
    }
  }

  @Override
  public void doLayout() {
    double k = echelle();
    double gauche = (getWidth() - partie.getWidth() * k) / 2 - partie.getX() * k;
    double haut = (getHeight() - partie.getHeight() * k) / 2 - partie.getY() * k;
    for (Dessin d : dessins) {
      JComponent champ = cases.containsKey(d.id) ? cases.get(d.id) : listes.get(d.id);
      if (champ == null) continue;
      champ.setBounds((int) Math.round(gauche + d.x * k), (int) Math.round(haut + d.y * k), (int) Math.round(d.largeur * k), (int) Math.round(d.hauteur * k));
      ecrireEn(champ, d, k);
    }
  }

  /** La partie visible de l'écran, dans les coordonnées du programme. */
  Rectangle2D partie() {
    return partie;
  }

  void montrer(List<Dessin> dessins) {
    this.dessins = dessins;
    if (dessins.stream().anyMatch(d -> d instanceof Dessin.Film && ((Dessin.Film) d).marche)) films.start();
    else films.stop();
    partie = new Rectangle2D.Double(0, 0, LARGEUR, HAUTEUR);
    // Comme dans l'ancien Tangara, le plus grand Cadre décide.
    double plusGrand = 0;
    for (Dessin d : dessins) {
      if (!(d instanceof Dessin.Cadre) || d.largeur * d.hauteur <= plusGrand) continue;
      plusGrand = d.largeur * d.hauteur;
      partie = new Rectangle2D.Double(d.x, d.y, d.largeur, d.hauteur);
    }
    poserCases();
    poserListes();
    repaint();
  }

  /** Un signe rouge, tant que le micro écoute. Un clic dessus le ferme : le programme a pu finir sans le faire. */
  void montrerMicro(boolean ouvert) {
    micro = ouvert;
    repaint();
  }

  private boolean surMicro(MouseEvent e) {
    return micro && signeMicro.contains(e.getPoint());
  }

  private void peindreMicro(Graphics2D g) {
    String texte = "Micro ouvert";
    g.setFont(getFont().deriveFont(java.awt.Font.BOLD, 14f));
    int large = g.getFontMetrics().stringWidth(texte) + 60;
    int x = getWidth() - large - 10;
    signeMicro.setBounds(x, 10, large, 28);
    g.setColor(new Color(0x11191d));
    g.fillRoundRect(x, 10, large, 28, 14, 14);
    g.setColor(new Color(0xe5342c));
    g.fillOval(x + 10, 18, 12, 12);
    g.setColor(Color.WHITE);
    g.drawString(texte, x + 28, 29);
    g.setStroke(new java.awt.BasicStroke(2f));
    g.drawLine(x + large - 20, 20, x + large - 12, 28);
    g.drawLine(x + large - 20, 28, x + large - 12, 20);
  }

  private double echelle() {
    return Math.min(getWidth() / partie.getWidth(), getHeight() / partie.getHeight());
  }

  /** L'endroit de la souris, dans les coordonnées du programme. */
  private double[] position(MouseEvent e) {
    double k = echelle();
    return new double[] {partie.getX() + (e.getX() - (getWidth() - partie.getWidth() * k) / 2) / k, partie.getY() + (e.getY() - (getHeight() - partie.getHeight() * k) / 2) / k};
  }

  private Dessin sous(MouseEvent e) {
    double x = position(e)[0];
    double y = position(e)[1];
    if (!partie.contains(x, y)) return null;
    for (int i = dessins.size() - 1; i >= 0; i--) if (dessins.get(i).cliquable(x, y)) return dessins.get(i);
    return null;
  }

  private static void adoucir(Graphics2D g) {
    g.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
    g.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING, RenderingHints.VALUE_TEXT_ANTIALIAS_ON);
    g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BICUBIC);
    g.setRenderingHint(RenderingHints.KEY_STROKE_CONTROL, RenderingHints.VALUE_STROKE_PURE);
  }

  private static void peindreFond(Graphics2D g, Rectangle2D partie) {
    int horizon = (int) (HAUTEUR * 0.62);
    g.setColor(CIEL);
    g.fill(partie);
    g.setColor(SOL);
    g.fill(new Rectangle2D.Double(partie.getX(), horizon, partie.getWidth(), Math.max(0, partie.getMaxY() - horizon)));
  }

  /** Une copie d'un morceau de l'écran, à sa taille normale. Ce qui est hors de l'écran est noir : voir photo.ts. */
  static BufferedImage photographier(List<Dessin> dessins, int x, int y, int largeur, int hauteur) {
    BufferedImage photo = new BufferedImage(largeur, hauteur, BufferedImage.TYPE_INT_RGB);
    // Même règle que « etendue » dans protocole.ts.
    double large = LARGEUR;
    double haute = HAUTEUR;
    for (Dessin d : dessins) {
      if (!(d instanceof Dessin.Cadre)) continue;
      large = Math.max(large, Math.ceil(d.x + d.largeur));
      haute = Math.max(haute, Math.ceil(d.y + d.hauteur));
    }
    Rectangle2D tout = new Rectangle2D.Double(0, 0, large, haute);
    Graphics2D g = photo.createGraphics();
    adoucir(g);
    g.translate(-x, -y);
    g.clip(tout);
    peindreFond(g, tout);
    for (Dessin d : dessins) d.photographier(g);
    g.dispose();
    return photo;
  }

  @Override
  protected void paintComponent(Graphics g0) {
    super.paintComponent(g0);
    Graphics2D g = (Graphics2D) g0.create();
    adoucir(g);
    double k = echelle();
    g.translate((getWidth() - partie.getWidth() * k) / 2, (getHeight() - partie.getHeight() * k) / 2);
    g.scale(k, k);
    g.translate(-partie.getX(), -partie.getY());
    g.clip(partie);
    peindreFond(g, partie);
    for (Dessin d : dessins) {
      d.montrer(g);
      if (d.id == papier && !geste.isEmpty()) ((Dessin.Papier) d).montrerGeste(g, geste);
    }
    g.dispose();
    if (micro) {
      Graphics2D dessus = (Graphics2D) g0.create();
      dessus.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
      dessus.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING, RenderingHints.VALUE_TEXT_ANTIALIAS_ON);
      peindreMicro(dessus);
      dessus.dispose();
    }
    // Sous Linux, l'image ne part à l'écran qu'à ce moment-là.
    java.awt.Toolkit.getDefaultToolkit().sync();
  }
}
