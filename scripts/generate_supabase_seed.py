"""Generates supabase/migrations/004_seed_ipl2027.sql from verified JSON data."""
import json
from pathlib import Path

ROOT = Path(r"D:\files\IPL Auction site")
DATA = ROOT / "data" / "ipl2027"
OUT = ROOT / "supabase" / "migrations" / "004_seed_ipl2027.sql"

FRANCHISES = [
    ("CSK", "Chennai Super Kings", "Super Kings", "Chennai", "#F9CD05", "#0081E9", "#101010", "Whistle Podu", 5, 200),
    ("MI", "Mumbai Indians", "Indians", "Mumbai", "#004BA0", "#D1AB3E", "#FFFFFF", "Duniya Hila Denge", 5, 0),
    ("RCB", "Royal Challengers Bengaluru", "Challengers", "Bengaluru", "#EC1C24", "#C9A449", "#FFFFFF", "Play Bold", 1, 0),
    ("KKR", "Kolkata Knight Riders", "Knight Riders", "Kolkata", "#3A225D", "#B3A123", "#FFFFFF", "Korbo Lorbo Jeetbo", 3, 600),
    ("SRH", "Sunrisers Hyderabad", "Sunrisers", "Hyderabad", "#FF822A", "#1C1C1C", "#101010", "Orange Army", 1, 0),
    ("RR", "Rajasthan Royals", "Royals", "Jaipur", "#EA1A85", "#004BA0", "#FFFFFF", "Halla Bol", 1, 0),
    ("DC", "Delhi Capitals", "Capitals", "Delhi", "#0078BC", "#EF1B23", "#FFFFFF", "Roar Macha", 0, 550),
    ("PBKS", "Punjab Kings", "Punjab Kings", "Mullanpur", "#DD1F2D", "#D7D8DA", "#FFFFFF", "Sadda Punjab", 0, 0),
    ("GT", "Gujarat Titans", "Titans", "Ahmedabad", "#1B2133", "#B89742", "#FFFFFF", "Aava De", 1, 0),
    ("LSG", "Lucknow Super Giants", "Super Giants", "Lucknow", "#0057E2", "#FF6B00", "#FFFFFF", "Gazab Andaz", 0, 0),
]


def sql_str(val):
    if val is None:
        return "NULL"
    return "'" + str(val).replace("'", "''") + "'"


def sql_num(val):
    return "NULL" if val is None else str(int(val))


def main():
    slots = json.loads((DATA / "player_slots.json").read_text(encoding="utf-8"))
    players = json.loads((DATA / "auction_players.json").read_text(encoding="utf-8"))
    retained = json.loads((DATA / "retained_players.json").read_text(encoding="utf-8"))

    lines = [
        "-- ============================================================================",
        "-- TATA IPL 2027 Official Verified Dataset Seed (39 Slots, 282 Auction, 184 Retained)",
        "-- ============================================================================",
        "",
    ]

    for f in FRANCHISES:
        lines.append(
            "INSERT INTO public.franchises (code, name, short_name, city, primary_color, secondary_color, text_on_primary, motto, titles, retention_deduction_lakhs) VALUES ("
            f"{sql_str(f[0])}, {sql_str(f[1])}, {sql_str(f[2])}, {sql_str(f[3])}, {sql_str(f[4])}, {sql_str(f[5])}, {sql_str(f[6])}, {sql_str(f[7])}, {f[8]}, {f[9]}"
            ") ON CONFLICT (code) DO UPDATE SET retention_deduction_lakhs = EXCLUDED.retention_deduction_lakhs;"
        )

    lines.append("")
    for s in slots:
        lines.append(
            "INSERT INTO public.player_slots (dataset_key, set_no, set_code, category_name, player_count) VALUES ("
            f"'ipl_2027_official', {s['setNo']}, {sql_str(s['setCode'])}, {sql_str(s['categoryName'])}, {s['playerCount']}"
            ") ON CONFLICT (dataset_key, set_no) DO UPDATE SET player_count = EXCLUDED.player_count;"
        )

    lines.append("")
    for p in players:
        lines.append(
            "INSERT INTO public.players (id, dataset_key, sr_no, slot_id, set_no, set_code, first_name, surname, full_name, country, is_overseas, state_association, dob, age, specialism, batting_style, bowling_style, test_caps, odi_caps, t20_caps, ipl_caps, ipl_2026_team, ipl_2026_matches, cua_status, base_price_lakhs) "
            f"SELECT {sql_str(p['id'])}, 'ipl_2027_official', {p['srNo']}, ps.id, {p['setNo']}, {sql_str(p['setCode'])}, "
            f"{sql_str(p['firstName'])}, {sql_str(p['surname'])}, {sql_str(p['fullName'])}, {sql_str(p['country'])}, "
            f"{'true' if p['isOverseas'] else 'false'}, {sql_str(p['stateAssociation'])}, {sql_str(p['dob'])}, {sql_num(p['age'])}, "
            f"{sql_str(p['specialism'])}, {sql_str(p['battingStyle'])}, {sql_str(p['bowlingStyle'])}, "
            f"{sql_num(p['testCaps'])}, {sql_num(p['odiCaps'])}, {sql_num(p['t20Caps'])}, {sql_num(p['iplCaps'])}, "
            f"{sql_str(p['ipl2026Team'])}, {sql_num(p['ipl2026Matches'])}, {sql_str(p['cuaStatus'])}, {p['basePriceLakhs']} "
            f"FROM public.player_slots ps WHERE ps.dataset_key = 'ipl_2027_official' AND ps.set_no = {p['setNo']} "
            "ON CONFLICT (id) DO NOTHING;"
        )

    lines.append("")
    for r in retained:
        lines.append(
            "INSERT INTO public.retained_players (id, dataset_key, franchise_code, full_name, raw_name, is_overseas, is_traded, country, role, salary_lakhs) VALUES ("
            f"{sql_str(r['id'])}, 'ipl_2027_official', {sql_str(r['franchiseCode'])}, {sql_str(r['fullName'])}, "
            f"{sql_str(r['rawName'])}, {'true' if r['isOverseas'] else 'false'}, {'true' if r['isTraded'] else 'false'}, "
            f"{sql_str(r['country'])}, {sql_str(r['role'])}, {r['salaryLakhs']}"
            ") ON CONFLICT (id) DO NOTHING;"
        )

    OUT.write_text("\n".join(lines), encoding="utf-8")
    print("Generated", OUT, "lines:", len(lines))


if __name__ == "__main__":
    main()
