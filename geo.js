/* Geografia: szacowanie odległości drogowej z kodu pocztowego / miejscowości.
   Współrzędne przybliżone (centrum miejscowości / strefy kodu). */
(function () {
  // Centra stref 2-cyfrowych kodów pocztowych
  const P2 = {
    "00":[52.23,21.01],"01":[52.25,20.95],"02":[52.19,20.99],"03":[52.27,21.05],"04":[52.22,21.12],
    "05":[52.20,21.00],"06":[52.88,20.62],"07":[52.80,21.60],"08":[52.05,22.10],"09":[52.55,19.80],
    "10":[53.78,20.49],"11":[54.00,20.90],"12":[53.60,21.40],"13":[53.25,20.20],"14":[53.80,19.80],
    "15":[53.13,23.16],"16":[53.60,23.00],"17":[52.70,23.20],"18":[53.00,22.20],"19":[53.90,22.30],
    "20":[51.25,22.57],"21":[51.45,22.70],"22":[50.90,23.30],"23":[50.80,22.40],"24":[51.35,22.00],
    "25":[50.87,20.63],"26":[51.10,20.80],"27":[50.85,21.40],"28":[50.50,20.80],"29":[50.85,19.97],
    "30":[50.05,19.93],"31":[50.07,20.00],"32":[50.10,20.00],"33":[49.85,20.80],"34":[49.70,19.70],
    "35":[50.04,22.00],"36":[50.00,21.90],"37":[50.30,22.40],"38":[49.65,21.70],"39":[50.15,21.40],
    "40":[50.26,19.02],"41":[50.32,18.95],"42":[50.70,19.10],"43":[49.90,19.00],"44":[50.15,18.60],
    "45":[50.67,17.93],"46":[50.90,18.00],"47":[50.30,18.10],"48":[50.40,17.40],"49":[50.80,17.50],
    "50":[51.11,17.03],"51":[51.13,17.06],"52":[51.08,17.00],"53":[51.09,16.98],"54":[51.12,16.94],
    "55":[51.10,17.00],"56":[51.30,17.00],"57":[50.60,16.80],"58":[50.85,16.10],"59":[51.10,15.90],
    "60":[52.41,16.93],"61":[52.41,16.95],"62":[52.40,17.20],"63":[51.90,17.40],"64":[52.40,16.50],
    "65":[51.94,15.50],"66":[52.30,15.40],"67":[51.70,16.00],"68":[51.60,15.20],"69":[52.40,14.80],
    "70":[53.43,14.55],"71":[53.45,14.53],"72":[53.60,14.70],"73":[53.30,15.10],"74":[53.00,14.60],
    "75":[54.19,16.17],"76":[54.40,16.90],"77":[54.00,17.30],"78":[53.80,16.00],"79":[53.80,16.00],
    "80":[54.37,18.62],"81":[54.50,18.53],"82":[54.00,19.20],"83":[54.10,18.30],"84":[54.60,18.00],
    "85":[53.12,18.01],"86":[53.35,18.40],"87":[53.00,18.80],"88":[52.75,18.00],"89":[53.40,17.60],
    "90":[51.76,19.46],"91":[51.79,19.44],"92":[51.76,19.52],"93":[51.73,19.47],"94":[51.77,19.40],
    "95":[51.80,19.40],"96":[52.00,20.20],"97":[51.35,19.70],"98":[51.55,18.80],"99":[52.15,19.40]
  };
  // Doprecyzowanie stref 3-cyfrowych (pierwsze 3 cyfry kodu)
  const P3 = {
    "050":[52.23,21.00],"051":[52.40,20.90],"052":[52.35,21.20],"053":[52.18,21.56],"054":[52.10,21.28],
    "055":[52.03,21.07],"056":[51.86,20.87],"058":[52.18,20.75],
    "260":[50.85,20.60],"261":[51.11,20.87],"262":[51.19,20.41],"263":[51.37,20.28],"264":[51.35,20.63],
    "265":[51.23,20.85],"266":[51.40,21.15],"267":[51.35,21.60],"268":[51.65,20.95],"269":[51.58,21.55],
    "420":[50.80,19.12],"421":[50.80,19.12],"422":[50.80,19.12],"423":[50.80,19.12],"424":[50.49,19.42],
    "425":[50.33,19.13],"426":[50.44,18.86],"427":[50.67,18.68],
    "620":[52.42,16.95],"621":[52.81,17.20],"622":[52.53,17.60],"623":[52.33,17.57],"624":[52.29,17.87],
    "625":[52.22,18.25],"626":[52.20,18.64],"627":[52.02,18.50],"628":[51.76,18.09],
    "630":[52.15,17.20],"631":[52.10,17.10],"632":[51.97,17.50],"634":[51.65,17.81],"635":[51.35,17.95],
    "637":[51.70,17.43],"638":[51.88,17.00],"639":[51.61,16.86],
    "640":[52.08,16.65],"641":[51.84,16.57],"642":[52.12,16.12],"643":[52.35,16.40],"644":[52.60,15.90],
    "645":[52.61,16.58],"646":[52.65,16.81],"647":[52.90,16.57],"648":[53.00,16.92],"649":[53.15,16.74],
    "660":[51.95,15.55],"661":[51.95,15.55],"662":[52.25,15.53],"663":[52.45,15.58],"664":[52.73,15.24],
    "665":[52.73,15.24],"666":[52.05,15.10],
    "720":[53.45,14.50],"721":[53.56,14.83],"722":[53.67,15.12],"723":[53.92,15.20],"724":[53.97,14.77],
    "725":[53.84,14.62],"726":[53.91,14.25],
    "780":[54.19,16.17],"781":[54.12,15.60],"782":[54.00,15.99],"783":[53.77,15.78],"784":[53.71,16.70],
    "785":[53.53,15.80],"786":[53.35,16.20],
    "870":[53.01,18.60],"871":[53.01,18.60],"872":[53.20,18.70],"873":[53.26,19.40],"874":[53.11,19.05],
    "875":[52.95,19.20],"876":[52.84,19.18],"877":[52.87,18.79],"878":[52.65,19.07],
    "960":[51.95,20.20],"961":[51.95,20.15],"962":[51.77,20.25],"963":[52.05,20.44],"965":[52.23,20.24]
  };
  // Miejscowości: nazwa|lat|lon|prefiks kodu
  const T = `Warszawa|52.23|21.01|00,01,02,03,04
Piaseczno|52.08|21.02|05
Józefów|52.14|21.23|05
Otwock|52.11|21.26|05
Celestynów|52.06|21.39|05
Karczew|52.08|21.25|05
Góra Kalwaria|51.98|21.21|05
Konstancin-Jeziorna|52.09|21.12|05
Raszyn|52.16|20.93|05
Puchały|52.16|20.90|05
Pruszków|52.17|20.80|05
Ożarów Mazowiecki|52.21|20.80|05
Macierzysz|52.21|20.83|05
Kopytów|52.21|20.68|05
Błonie|52.20|20.62|05
Grodzisk Mazowiecki|52.11|20.63|05
Milanówek|52.12|20.67|05
Brwinów|52.14|20.72|05
Michałowice|52.16|20.87|05
Nadarzyn|52.10|20.80|05
Lesznowola|52.03|20.93|05
Tarczyn|51.98|20.83|05
Grójec|51.87|20.87|05
Mogielnica|51.69|20.72|05
Warka|51.78|21.19|05
Łomianki|52.33|20.89|05
Izabelin|52.30|20.81|05
Stare Babice|52.26|20.84|05
Leszno|52.26|20.59|05
Legionowo|52.40|20.93|05
Jabłonna|52.38|20.92|05
Nieporęt|52.43|21.04|05
Kazuń Nowy|52.42|20.68|05
Czosnów|52.38|20.70|05
Nowy Dwór Mazowiecki|52.43|20.72|05
Marki|52.33|21.10|05
Ząbki|52.29|21.11|05
Zielonka|52.30|21.16|05
Kobyłka|52.34|21.20|05
Wołomin|52.34|21.24|05
Radzymin|52.42|21.18|05
Tłuszcz|52.43|21.44|05
Sulejówek|52.25|21.28|05
Halinów|52.23|21.35|05
Wiązowna|52.17|21.30|05
Mińsk Mazowiecki|52.18|21.56|05
Dąbrówka|52.48|21.28|05
Duchnów|52.20|21.33|05
Kołbiel|52.06|21.48|05
Ciechanów|52.88|20.62|06
Mława|53.11|20.38|06
Pułtusk|52.70|21.08|06
Maków Mazowiecki|52.87|21.10|06
Przasnysz|53.02|20.88|06
Płońsk|52.62|20.38|09
Ostrołęka|53.08|21.57|07
Wyszków|52.59|21.46|07
Ostrów Mazowiecka|52.80|21.89|07
Węgrów|52.40|22.02|07
Siedlce|52.17|22.29|08
Garwolin|51.90|21.61|08
Łuków|51.93|22.38|08
Sokołów Podlaski|52.41|22.25|08
Ryki|51.63|21.93|08
Płock|52.55|19.71|09
Gostynin|52.43|19.46|09
Sierpc|52.86|19.67|09
Wyszogród|52.39|20.19|09
Nowe Miasto|52.65|20.63|09
Olsztyn|53.78|20.49|10
Dobre Miasto|53.99|20.40|11
Stawiguda|53.68|20.40|11
Bartoszyce|54.25|20.81|11
Kętrzyn|54.08|21.38|11
Giżycko|54.04|21.76|11
Mrągowo|53.86|21.30|11
Olsztynek|53.59|20.29|11
Lidzbark Warmiński|54.13|20.58|11
Szczytno|53.56|20.99|12
Pisz|53.63|21.81|12
Nidzica|53.36|20.43|13
Działdowo|53.24|20.17|13
Nowe Miasto Lubawskie|53.42|19.59|13
Ostróda|53.70|19.97|14
Iława|53.60|19.57|14
Pasłęk|54.06|19.66|14
Braniewo|54.38|19.82|14
Białystok|53.13|23.16|15
Ignatki|53.07|23.08|16
Suwałki|54.10|22.93|16
Augustów|53.84|22.98|16
Sokółka|53.41|23.50|16
Wasilków|53.20|23.20|16
Bielsk Podlaski|52.77|23.19|17
Hajnówka|52.74|23.58|17
Siemiatycze|52.43|22.86|17
Łomża|53.18|22.06|18
Zambrów|52.98|22.25|18
Czyżew|52.80|22.31|18
Wysokie Mazowieckie|52.92|22.52|18
Ełk|53.83|22.36|19
Gołdap|54.31|22.30|19
Olecko|54.03|22.50|19
Grajewo|53.65|22.45|19
Lublin|51.25|22.57|20
Świdnik|51.22|22.70|21
Marysin|51.29|22.43|21
Lubartów|51.46|22.61|21
Biała Podlaska|52.03|23.12|21
Radzyń Podlaski|51.78|22.62|21
Łęczna|51.30|22.88|21
Parczew|51.64|22.90|21
Chełm|51.13|23.47|22
Zamość|50.72|23.25|22
Hrubieszów|50.81|23.89|22
Krasnystaw|50.98|23.17|22
Tomaszów Lubelski|50.45|23.42|22
Kraśnik|50.92|22.22|23
Janów Lubelski|50.71|22.41|23
Biłgoraj|50.54|22.72|23
Bychawa|51.01|22.53|23
Puławy|51.42|21.97|24
Poniatowa|51.18|22.07|24
Opole Lubelskie|51.15|21.97|24
Nałęczów|51.29|22.21|24
Kielce|50.87|20.63|25
Morawica|50.75|20.63|26
Chęciny|50.80|20.46|26
Skarżysko-Kamienna|51.11|20.87|26
Końskie|51.19|20.41|26
Opoczno|51.38|20.28|26
Przysucha|51.36|20.63|26
Szydłowiec|51.23|20.86|26
Radom|51.40|21.15|26
Pionki|51.48|21.45|26
Zwoleń|51.36|21.59|26
Białobrzegi|51.65|20.95|26
Kozienice|51.58|21.55|26
Starachowice|51.05|21.07|27
Ostrowiec Świętokrzyski|50.93|21.39|27
Sandomierz|50.68|21.75|27
Opatów|50.80|21.43|27
Busko-Zdrój|50.47|20.72|28
Pińczów|50.52|20.53|28
Jędrzejów|50.64|20.30|28
Staszów|50.56|21.17|28
Włoszczowa|50.85|19.97|29
Kraków|50.06|19.94|30,31
Niepołomice|50.04|20.22|32
Wieliczka|49.99|20.06|32
Skawina|49.98|19.83|30
Zabierzów|50.11|19.80|32
Niegoszowice|50.12|19.73|32
Rząska|50.10|19.86|30
Wola Batorska|50.06|20.28|32
Bochnia|49.97|20.43|32
Olkusz|50.28|19.57|32
Chrzanów|50.14|19.40|32
Trzebinia|50.16|19.47|32
Krzeszowice|50.13|19.63|32
Myślenice|49.83|19.94|32
Jawornik|49.82|19.97|32
Morawica|50.03|19.81|32
Miechów|50.36|20.03|32
Proszowice|50.19|20.29|32
Tarnów|50.01|20.99|33
Nowy Sącz|49.62|20.69|33
Brzesko|49.97|20.61|32
Dąbrowa Tarnowska|50.17|20.99|33
Grybów|49.62|20.95|33
Limanowa|49.71|20.42|34
Nowy Targ|49.48|20.03|34
Zakopane|49.30|19.95|34
Wadowice|49.88|19.49|34
Żywiec|49.69|19.19|34
Jordanów|49.65|19.83|34
Sucha Beskidzka|49.74|19.59|34
Andrychów|49.85|19.34|34
Kalwaria Zebrzydowska|49.87|19.68|34
Maków Podhalański|49.73|19.68|34
Rabka-Zdrój|49.61|19.96|34
Rzeszów|50.04|22.00|35
Łańcut|50.07|22.23|37
Zaczernie|50.09|22.01|36
Kolbuszowa|50.24|21.78|36
Ropczyce|50.05|21.61|39
Strzyżów|49.87|21.79|38
Przemyśl|49.78|22.77|37
Jarosław|50.02|22.68|37
Przeworsk|50.06|22.49|37
Stalowa Wola|50.58|22.05|37
Nisko|50.52|22.14|37
Leżajsk|50.26|22.42|37
Krosno|49.69|21.77|38
Sanok|49.56|22.21|38
Jasło|49.75|21.47|38
Gorlice|49.66|21.16|38
Brzozów|49.70|22.02|36
Lesko|49.47|22.33|38
Blizne|49.75|22.00|36
Mielec|50.29|21.42|39
Dębica|50.05|21.41|39
Katowice|50.26|19.02|40
Chorzów|50.30|18.95|41
Bytom|50.35|18.92|41
Sosnowiec|50.29|19.10|41
Zabrze|50.32|18.79|41
Ruda Śląska|50.26|18.86|41
Siemianowice Śląskie|50.31|19.03|41
Piekary Śląskie|50.38|18.95|41
Dąbrowa Górnicza|50.32|19.19|41
Mysłowice|50.24|19.14|41
Tarnowskie Góry|50.44|18.86|42
Częstochowa|50.81|19.12|42
Kłomnice|50.92|19.36|42
Kłobuck|50.90|18.94|42
Myszków|50.58|19.32|42
Zawiercie|50.49|19.42|42
Będzin|50.33|19.13|42
Czeladź|50.32|19.08|41
Lubliniec|50.67|18.68|42
Tychy|50.12|19.00|43
Pszczyna|49.98|18.95|43
Bielsko-Biała|49.82|19.04|43
Cieszyn|49.75|18.63|43
Skoczów|49.80|18.79|43
Ustroń|49.72|18.81|43
Czechowice-Dziedzice|49.91|19.00|43
Jaworzno|50.20|19.27|43
Mikołów|50.17|18.90|43
Oświęcim|50.03|19.22|32
Gliwice|50.29|18.67|44
Rybnik|50.10|18.55|44
Wodzisław Śląski|50.00|18.46|44
Jastrzębie-Zdrój|49.95|18.59|44
Żory|50.04|18.70|44
Knurów|50.22|18.67|44
Racibórz|50.09|18.22|47
Opole|50.67|17.93|45
Kluczbork|50.97|18.22|46
Wołczyn|51.02|18.05|46
Namysłów|51.08|17.72|46
Olesno|50.88|18.42|46
Krapkowice|50.48|17.97|47
Kędzierzyn-Koźle|50.35|18.21|47
Strzelce Opolskie|50.51|18.30|47
Głogówek|50.35|17.86|48
Nysa|50.47|17.33|48
Prudnik|50.32|17.58|48
Głuchołazy|50.31|17.38|48
Brzeg|50.86|17.47|49
Grodków|50.70|17.38|49
Niemodlin|50.64|17.62|49
Wrocław|51.11|17.03|50,51,52,53,54
Siechnice|51.04|17.15|55
Kąty Wrocławskie|51.03|16.77|55
Oława|50.95|17.29|55
Trzebnica|51.31|17.06|55
Środa Śląska|51.16|16.60|55
Sobótka|50.90|16.74|55
Szewce|51.21|16.97|55
Długołęka|51.18|17.20|55
Kobierzyce|51.03|16.93|55
Wilczyce|51.15|17.13|55
Oleśnica|51.21|17.38|56
Milicz|51.53|17.27|56
Brzeg Dolny|51.27|16.72|56
Wołów|51.34|16.64|56
Syców|51.31|17.72|56
Góra|51.67|16.54|56
Kłodzko|50.44|16.66|57
Ząbkowice Śląskie|50.59|16.81|57
Strzelin|50.78|17.07|57
Bystrzyca Kłodzka|50.30|16.65|57
Wałbrzych|50.77|16.28|58
Jedlina-Zdrój|50.72|16.35|58
Świdnica|50.84|16.49|58
Dzierżoniów|50.73|16.65|58
Jelenia Góra|50.90|15.73|58
Kamienna Góra|50.78|16.03|58
Bielawa|50.69|16.62|58
Legnica|51.21|16.16|59
Lubin|51.40|16.20|59
Bolesławiec|51.26|15.57|59
Zgorzelec|51.15|15.01|59
Lubań|51.12|15.29|59
Mirsk|50.97|15.38|59
Lwówek Śląski|51.11|15.59|59
Złotoryja|51.13|15.92|59
Chojnów|51.27|15.94|59
Polkowice|51.50|16.07|59
Jawor|51.05|16.19|59
Poznań|52.41|16.93|60,61
Swarzędz|52.41|17.08|62
Kostrzyn|52.40|17.23|62
Kostrzyn Wielkopolski|52.40|17.23|62
Komorniki|52.34|16.81|62
Stęszew|52.28|16.70|62
Tarnowo Podgórne|52.47|16.68|62
Złotniki|52.49|16.84|62
Janikowo|52.48|17.01|62
Kobylnica|52.45|17.09|62
Kobylnica|54.44|17.00|76
Blizne Jasiński|52.24|20.84|05
Suchy Las|52.47|16.88|62
Luboń|52.35|16.88|62
Mosina|52.25|16.85|62
Murowana Goślina|52.57|17.01|62
Kórnik|52.25|17.09|62
Czerwonak|52.47|16.98|62
Buk|52.36|16.52|64
Wągrowiec|52.81|17.20|62
Gniezno|52.54|17.60|62
Mieścisko|52.75|17.42|62
Września|52.33|17.57|62
Słupca|52.29|17.87|62
Konin|52.22|18.25|62
Koło|52.20|18.64|62
Turek|52.02|18.50|62
Kalisz|51.76|18.09|62
Środa Wielkopolska|52.23|17.28|63
Gowarzewo|52.35|17.13|63
Zaniemyśl|52.15|17.17|63
Książ Wielkopolski|52.06|17.24|63
Jarocin|51.97|17.50|63
Ostrów Wielkopolski|51.65|17.81|63
Krotoszyn|51.70|17.43|63
Gostyń|51.88|17.01|63
Rawicz|51.61|16.86|63
Pleszew|51.90|17.79|63
Ostrzeszów|51.43|17.94|63
Kępno|51.28|17.99|63
Kościan|52.08|16.65|64
Leszno|51.84|16.57|64
Wolsztyn|52.12|16.12|64
Grodzisk Wielkopolski|52.23|16.37|62
Nowy Tomyśl|52.32|16.13|64
Niepruszewo|52.38|16.60|64
Międzychód|52.60|15.89|64
Szamotuły|52.61|16.58|64
Wronki|52.71|16.38|64
Oborniki|52.65|16.81|64
Czarnków|52.90|16.57|64
Chodzież|53.00|16.92|64
Piła|53.15|16.74|64
Trzcianka|53.04|16.46|64
Złotów|53.36|17.04|77
Zielona Góra|51.94|15.50|65
Sulechów|52.08|15.63|66
Świebodzin|52.25|15.53|66
Międzyrzecz|52.45|15.58|66
Gorzów Wielkopolski|52.73|15.24|66
Krosno Odrzańskie|52.05|15.10|66
Strzelce Krajeńskie|52.88|15.53|66
Głogów|51.66|16.08|67
Nowa Sól|51.80|15.71|67
Wschowa|51.80|16.32|67
Żary|51.64|15.14|68
Żagań|51.62|15.32|68
Lubsko|51.79|14.97|68
Słubice|52.35|14.56|69
Sulęcin|52.44|15.12|69
Rzepin|52.35|14.83|69
Kostrzyn nad Odrą|52.59|14.65|66
Szczecin|53.43|14.55|70,71
Police|53.55|14.57|72
Dołuje|53.44|14.43|72
Goleniów|53.56|14.83|72
Nowogard|53.67|15.12|72
Gryfice|53.92|15.20|72
Kamień Pomorski|53.97|14.77|72
Świnoujście|53.91|14.25|72
Międzyzdroje|53.93|14.45|72
Stargard|53.34|15.05|73
Stargard Szczeciński|53.34|15.05|73
Pyrzyce|53.15|14.89|74
Choszczno|53.17|15.42|73
Gryfino|53.25|14.49|74
Myślibórz|52.92|14.87|74
Chojna|52.96|14.43|74
Barlinek|52.99|15.22|74
Dębno|52.74|14.70|74
Mieszkowice|52.78|14.49|74
Koszalin|54.19|16.17|75
Słupsk|54.46|17.03|76
Ustka|54.58|16.86|76
Darłowo|54.42|16.41|76
Sławno|54.36|16.68|76
Bytów|54.17|17.49|77
Miastko|54.00|16.98|77
Człuchów|53.67|17.36|77
Kołobrzeg|54.18|15.58|78
Gościno|54.05|15.65|78
Białogard|54.01|15.99|78
Świdwin|53.77|15.78|78
Szczecinek|53.71|16.70|78
Drawsko Pomorskie|53.53|15.81|78
Wałcz|53.27|16.47|78
Mirosławiec|53.34|16.08|78
Gdańsk|54.37|18.62|80
Gdynia|54.52|18.53|81
Sopot|54.44|18.56|81
Pruszcz Gdański|54.26|18.64|83
Żukowo|54.34|18.36|83
Kartuzy|54.33|18.20|83
Tczew|54.09|18.78|83
Starogard Gdański|53.97|18.53|83
Kościerzyna|54.12|17.98|83
Chwaszczyno|54.44|18.42|80
Wejherowo|54.61|18.24|84
Rumia|54.57|18.39|84
Reda|54.60|18.35|84
Puck|54.72|18.41|84
Lębork|54.54|17.75|84
Malbork|54.04|19.03|82
Elbląg|54.16|19.40|82
Kwidzyn|53.73|18.93|82
Sztum|53.92|19.03|82
Nowy Dwór Gdański|54.21|19.12|82
Bydgoszcz|53.12|18.01|85
Solec Kujawski|53.08|18.23|86
Świecie|53.41|18.45|86
Chełmno|53.35|18.42|86
Grudziądz|53.48|18.75|86
Nakło nad Notecią|53.14|17.60|89
Toruń|53.01|18.60|87
Chełmża|53.18|18.60|87
Wąbrzeźno|53.28|18.95|87
Brodnica|53.26|19.40|87
Golub-Dobrzyń|53.11|19.05|87
Rypin|53.07|19.41|87
Lipno|52.84|19.18|87
Ciechocinek|52.88|18.79|87
Aleksandrów Kujawski|52.88|18.70|87
Włocławek|52.65|19.07|87
Inowrocław|52.80|18.26|88
Janikowo|52.75|18.11|88
Kruszwica|52.68|18.33|88
Mogilno|52.66|17.95|88
Żnin|52.85|17.72|88
Barcin|52.87|17.94|88
Chojnice|53.70|17.56|89
Tuchola|53.59|17.86|89
Sępólno Krajeńskie|53.45|17.53|89
Więcbork|53.35|17.49|89
Łódź|51.76|19.46|90,91,92,93,94
Zgierz|51.86|19.41|95
Pabianice|51.66|19.35|95
Ozorków|51.96|19.29|95
Konstantynów Łódzki|51.75|19.33|95
Aleksandrów Łódzki|51.82|19.30|95
Stryków|51.90|19.60|95
Koluszki|51.74|19.82|95
Brzeziny|51.80|19.75|95
Rzgów|51.66|19.49|95
Głowno|51.96|19.72|95
Skierniewice|51.96|20.15|96
Kowiesy|51.86|20.43|96
Rawa Mazowiecka|51.77|20.25|96
Żyrardów|52.06|20.44|96
Mszczonów|51.97|20.52|96
Sochaczew|52.23|20.24|96
Osowiec|52.04|20.58|96
Teresin|52.22|20.43|96
Piotrków Trybunalski|51.41|19.70|97
Bełchatów|51.37|19.36|97
Tomaszów Mazowiecki|51.53|20.01|97
Radomsko|51.07|19.45|97
Opoczno|51.38|20.28|26
Sieradz|51.60|18.73|98
Zduńska Wola|51.60|18.94|98
Łask|51.59|19.13|98
Wieluń|51.22|18.57|98
Wieruszów|51.29|18.16|98
Kutno|52.23|19.36|99
Łęczyca|52.06|19.20|99
Łowicz|52.11|19.94|99
Zduny|52.15|19.80|99
Krośniewice|52.26|19.17|99`;
  const norm = s => String(s || '').toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z]/g, '');
  const towns = T.split('\n').map(l => { const [n, a, b, p] = l.split('|'); return { n, k: norm(n), lat: +a, lon: +b, p: p.split(',') }; });

  const rad = d => d * Math.PI / 180;
  function hav(a, b) {
    const dLat = rad(b[0] - a[0]), dLon = rad(b[1] - a[1]);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLon / 2) ** 2;
    return 2 * 6371 * Math.asin(Math.sqrt(h));
  }
  function centroid(code) {
    const d = String(code || '').replace(/\D/g, '');
    if (d.length < 2) return null;
    return P3[d.slice(0, 3)] || P2[d.slice(0, 2)] || null;
  }
  function excelDate(n) { const d = new Date(Date.UTC(1899, 11, 30) + Math.round(n) * 864e5); return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() }; }
  const p2 = n => String(n).padStart(2, '0'), p3 = n => String(n).padStart(3, '0');

  /* Kandydaci kodu pocztowego. Excel zamienia kody typu "32-007" na daty;
     odtwarzamy możliwe zapisy, a wybór robimy wg miejscowości. */
  function postalCandidates(v, fileYear) {
    if (v === null || v === undefined || v === '') return [];
    if (typeof v === 'string') {
      const s = v.trim(); const m = s.match(/^(\d{2})\s*-?\s*(\d{3})$/);
      if (m) return [m[1] + '-' + m[2]];
      return s ? [s] : [];
    }
    const n = Math.round(Number(v)); if (!isFinite(n)) return [];
    const c = []; const { y, m, d } = excelDate(n); const yy = y % 100;
    if (d === 1 && yy > 31) { c.push(p2(m) + '-' + p3(yy)); c.push(p2(yy) + '-' + p3(m)); }
    if (fileYear && Math.abs(y - fileYear) <= 1) { c.push(p2(d) + '-' + p3(m)); if (d > 12) c.push(p2(m) + '-' + p3(d)); }
    if (!c.length && n >= 10000 && n <= 99999) { const s = String(n); c.push(s.slice(0, 2) + '-' + s.slice(2)); }
    return [...new Set(c)];
  }
  function findTowns(city) {
    const k = norm(city); if (k.length < 3) return [];
    const exact = towns.filter(t => t.k === k);
    if (exact.length) return exact;
    return towns.filter(t => (k.length >= 5 && t.k.startsWith(k)) || (t.k.length >= 5 && k.startsWith(t.k)));
  }
  /* Ustala punkt docelowy: {code, lat, lon, how, sure} */
  function locate(rawCode, city, fileYear) {
    const cands = postalCandidates(rawCode, fileYear);
    const tw = findTowns(city);
    let best = null;
    for (const code of (cands.length ? cands : [null])) {
      const cen = code ? centroid(code) : null;
      for (const t of tw) {
        const pre = code ? code.replace(/\D/g, '') : '';
        const prefOk = !!code && t.p.some(x => pre.startsWith(x));
        const dist = cen ? hav(cen, [t.lat, t.lon]) : 999;
        const score = (prefOk ? 0 : 1000) + dist;
        if (!best || score < best.score) best = { score, code, lat: t.lat, lon: t.lon, how: 'miejscowość ' + t.n, ok: prefOk || dist < 70 };
      }
    }
    if (best && best.ok) return { code: best.code || (cands[0] || ''), lat: best.lat, lon: best.lon, how: best.how, sure: true };
    const code = cands[0] || '';
    const cen = centroid(code);
    if (cen) return { code, lat: cen[0], lon: cen[1], how: 'strefa kodu ' + code.slice(0, 4) + 'x', sure: cands.length === 1 };
    if (tw.length === 1) return { code, lat: tw[0].lat, lon: tw[0].lon, how: 'miejscowość ' + tw[0].n, sure: false };
    return { code, lat: null, lon: null, how: 'nie rozpoznano', sure: false };
  }
  function roadKm(origin, pt, factor) {
    if (!pt || pt.lat == null) return null;
    return Math.max(5, Math.round(hav(origin, [pt.lat, pt.lon]) * (factor || 1.25)));
  }
  window.GEO = { locate, roadKm, postalCandidates, hav, norm, towns };
})();
