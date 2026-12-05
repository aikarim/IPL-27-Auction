"""
Deterministic extractor & validator for TATA IPL 2027 PDF datasets.
Outputs verified JSON files in data/ipl2027/ and validates all checksums.
"""
import csv
import json
import os
from collections import Counter
from pathlib import Path

import pdfplumber

ROOT = Path(r"D:\files\IPL Auction site")
AUCTION_PDF = ROOT / "TATA_IPL_2027_Auction_List_3rd_December.pdf"
RETAINED_PDF = ROOT / "TATA_IPL_2027_-_Retained_Player_List.pdf"
OUT_DIR = ROOT / "data" / "ipl2027"

TOP_TEAMS = ["CSK", "DC", "GT", "KKR", "LSG"]
BOT_TEAMS = ["MI", "PBKS", "RR", "RCB", "SRH"]

RETAINED_ROLES_BY_TEAM = {
    "CSK": {
        "BATTER": ["Ruturaj Gaikwad", "Ayush Mhatre", "Dewald Brevis", "Sarfaraz Khan"],
        "WICKETKEEPER": ["Sanju Samson", "Urvil Patel", "Kartik Sharma"],
        "ALL-ROUNDER": ["Liam Livingstone", "Jack Edwards", "Shivam Dube", "Jamie Overton", "Ramakrishna Ghosh", "Shreyas Gopal"],
        "BOWLER": ["Akeal Hosein", "Noor Ahmad", "Gurjapneet Singh", "Anshul Kamboj", "Mukesh Choudhary", "Rahul Chahar"],
    },
    "LSG": {
        "BATTER": ["Akshat Raghuwanshi", "Ayush Badoni"],
        "WICKETKEEPER": ["Josh Inglis", "Mukul Choudhary", "Nicholas Pooran"],
        "ALL-ROUNDER": ["Abdul Samad", "Aiden Markram", "Arjun Tendulkar", "Arshin Kulkarni", "Mitchell Marsh", "Sam Curran", "Shahbaz Ahmed"],
        "BOWLER": ["Akash Singh", "Digvesh Rathi", "Kuldeep Yadav", "Mayank Yadav", "Mohsin Khan", "Prince Yadav"],
    },
    "RCB": {
        "BATTER": ["Rajat Patidar", "Virat Kohli", "Devdutt Padikkal", "Tim David"],
        "WICKETKEEPER": ["Jitesh Sharma", "Phil Salt", "Jordan Cox"],
        "ALL-ROUNDER": ["Krunal Pandya", "Romario Shepherd", "Venkatesh Iyer", "Kanishk Chouhan"],
        "BOWLER": ["Bhuvneshwar Kumar", "Josh Hazlewood", "Nuwan Thushara", "Jacob Duffy", "Rasikh Dar", "Suyash Sharma", "Vicky Ostwal", "Abhinandan Singh", "Yash Dayal"],
    },
    "MI": {
        "BATTER": ["Rohit Sharma", "Suryakumar Yadav", "Tilak Varma"],
        "WICKETKEEPER": ["Ryan Rickelton", "Quinton de Kock"],
        "ALL-ROUNDER": ["Naman Dhir", "Corbin Bosch", "Mitchell Santner", "Sherfane Rutherford", "Will Jacks", "Shardul Thakur", "Raj Angad Bawa"],
        "BOWLER": ["Jasprit Bumrah", "Arshdeep Singh", "Ashwani Kumar", "Raghu Sharma"],
    },
    "SRH": {
        "BATTER": ["Aniket Verma", "Smaran Ravichandran"],
        "WICKETKEEPER": ["Ishan Kishan", "Heinrich Klaasen", "Salil Arora"],
        "ALL-ROUNDER": ["Pat Cummins", "Abhishek Sharma", "Nitish Kumar Reddy", "Brydon Carse", "Harsh Dubey"],
        "BOWLER": ["Praful Hinge", "Sakib Hussain", "Shivang Kumar", "Krains Fuletra", "Eshan Malinga", "T Natarajan", "Nathan Ellis", "Khaleel Ahmed"],
    },
    "PBKS": {
        "BATTER": ["Shreyas Iyer", "Priyansh Arya", "Harnoor Singh"],
        "WICKETKEEPER": ["Prabhsimran Singh", "Vishnu Vinod"],
        "ALL-ROUNDER": ["Marcus Stoinis", "Hardik Pandya", "Marco Jansen", "Shashank Singh", "Azmatullah Omarzai", "Cooper Connolly", "Musheer Khan", "Harpreet Brar", "Suryansh Shedge"],
        "BOWLER": ["Yuzvendra Chahal", "Xavier Bartlett", "Vijaykumar Vyshak", "Yash Thakur", "Ben Dwarshuis"],
    },
    "RR": {
        "BATTER": ["Aman Rao Perala", "Shubham Dubey", "Vaibhav Sooryavanshi", "Yashasvi Jaiswal"],
        "WICKETKEEPER": ["Dhruv Jurel", "Donovan Ferreira", "Lhuan-dre Pretorius"],
        "ALL-ROUNDER": ["Dasun Shanaka", "Ravindra Jadeja", "Riyan Parag"],
        "BOWLER": ["Brijesh Sharma", "Jofra Archer", "Manimaran Siddharth", "Mohammed Shami", "Nandre Burger", "Ravi Bishnoi", "Sandeep Sharma", "Sushant Mishra", "Yash Raj Punja"],
    },
    "DC": {
        "BATTER": ["Ashutosh Sharma", "Prithvi Shaw", "David Miller", "Sameer Rizvi", "Tripurana Vijay"],
        "WICKETKEEPER": ["Rishabh Pant", "KL Rahul", "Tristan Stubbs"],
        "ALL-ROUNDER": ["Madhav Tiwari", "Vipraj Nigam", "Axar Patel"],
        "BOWLER": ["Auqib Nabi", "Mukesh Kumar", "Zeeshan Ansari", "Kyle Jamieson", "Lungi Ngidi"],
    },
    "GT": {
        "BATTER": ["Sai Sudharsan", "Shubman Gill"],
        "WICKETKEEPER": ["Anuj Rawat", "Kumar Kushagra", "Tom Banton", "Jos Buttler"],
        "ALL-ROUNDER": ["Rahul Tewatia", "Rashid Khan", "Glenn Phillips", "Arshad Khan", "Jason Holder", "Nishant Sindhu", "Washington Sundar"],
        "BOWLER": ["Kagiso Rabada", "Ashok Sharma", "Manav Suthar", "Gurnoor Brar", "Mohammed Siraj", "Harshal Patel", "Jayant Yadav", "Prasidh Krishna", "R Sai Kishore"],
    },
    "KKR": {
        "BATTER": ["Angkrish Raghuvanshi", "Manish Pandey", "Rinku Singh", "Sarthak Ranjan"],
        "WICKETKEEPER": ["Finn Allen", "Tim Seifert"],
        "ALL-ROUNDER": ["Anukul Roy", "Cameron Green", "Ramandeep Singh", "Rovman Powell", "Sunil Narine"],
        "BOWLER": ["Harshit Rana", "Kartik Tyagi", "Prashant Solanki", "Saurabh Dubey", "Vaibhav Arora", "Varun Chakaravarthy"],
    },
}

RETAINED_NAME_ALIASES = {
    ("SRH", "t natarajan"): "T. Natarajan",
    ("PBKS", "harnoor singh"): "Harnoor Pannu",
    ("PBKS", "vijaykumar vyshak"): "Vyshak Vijaykumar",
    ("DC", "auqib nabi"): "Auqib Dar",
    ("DC", "lungi ngidi"): "Lungisani Ngidi",
    ("GT", "arshad khan"): "Mohd. Arshad Khan",
    ("GT", "gurnoor brar"): "Gurnoor Singh Brar",
    ("GT", "mohammed siraj"): "Mohammad Siraj",
    ("GT", "r sai kishore"): "R. Sai Kishore",
}


def build_retained_role_lookup():
    lookup = {}
    for team, roles in RETAINED_ROLES_BY_TEAM.items():
        for role, names in roles.items():
            for n in names:
                key = n.lower()
                if (team, key) in RETAINED_NAME_ALIASES:
                    key = RETAINED_NAME_ALIASES[(team, key)].lower()
                lookup[(team, key)] = role
    return lookup


RETAINED_ROLE_LOOKUP = build_retained_role_lookup()

SET_CODE_NAMES = {
    "BA": "Capped Batters",
    "AL": "Capped All-rounders",
    "WK": "Capped Wicketkeepers",
    "FA": "Capped Fast Bowlers",
    "SP": "Capped Spinners",
    "UBA": "Uncapped Batters",
    "UAL": "Uncapped All-rounders",
    "UWK": "Uncapped Wicketkeepers",
    "UFA": "Uncapped Fast Bowlers",
    "USP": "Uncapped Spinners",
}


def set_label_from_code(set_code: str) -> str:
    prefix = "".join(ch for ch in set_code if ch.isalpha())
    num = "".join(ch for ch in set_code if ch.isdigit())
    base = SET_CODE_NAMES.get(prefix, set_code)
    return f"{base} — Set {num}" if num else base


def parse_auction():
    players = []
    with pdfplumber.open(AUCTION_PDF) as pdf:
        for page_num, page in enumerate(pdf.pages, start=1):
            table = page.extract_tables()[0]
            for row in table[1:]:
                c = [x.replace("\n", " ").strip() if x else "" for x in row]
                if not c[0].isdigit():
                    continue
                first_name = c[3]
                surname = c[4]
                full_name = f"{first_name} {surname}".strip()
                players.append(
                    {
                        "id": f"auc-{int(c[0]):03d}",
                        "srNo": int(c[0]),
                        "setNo": int(c[1]),
                        "setCode": c[2],
                        "firstName": first_name,
                        "surname": surname,
                        "fullName": full_name,
                        "country": c[5],
                        "isOverseas": c[5].lower() != "india",
                        "stateAssociation": c[6] or None,
                        "dob": c[7] or None,
                        "age": int(c[8]) if c[8].isdigit() else None,
                        "specialism": c[9],
                        "battingStyle": c[10] or None,
                        "bowlingStyle": c[11] or None,
                        "testCaps": int(c[12]) if c[12].isdigit() else None,
                        "odiCaps": int(c[13]) if c[13].isdigit() else None,
                        "t20Caps": int(c[14]) if c[14].isdigit() else None,
                        "iplCaps": int(c[15]) if c[15].isdigit() else None,
                        "ipl2026Team": c[16] or None,
                        "ipl2026Matches": int(c[17]) if c[17].isdigit() else None,
                        "cuaStatus": c[18],
                        "basePriceLakhs": int(c[19]),
                    }
                )

    # Validate sequence & slots
    assert len(players) == 282, f"Expected 282 players, got {len(players)}"
    assert [p["srNo"] for p in players] == list(range(1, 283)), "Sr No sequence broken"
    names = [p["fullName"].lower() for p in players]
    assert len(names) == len(set(names)), "Duplicate fullName in auction list"

    slots_dict = {}
    for p in players:
        key = p["setNo"]
        if key not in slots_dict:
            slots_dict[key] = {
                "setNo": p["setNo"],
                "setCode": p["setCode"],
                "categoryName": set_label_from_code(p["setCode"]),
                "playerCount": 0,
            }
        assert slots_dict[key]["setCode"] == p["setCode"]
        slots_dict[key]["playerCount"] += 1

    slots = [slots_dict[k] for k in sorted(slots_dict.keys())]
    assert len(slots) == 39, f"Expected 39 slots, got {len(slots)}"
    return players, slots


def parse_retained():
    with pdfplumber.open(RETAINED_PDF) as pdf:
        page = pdf.pages[0]
        tables = page.extract_tables()

    retained_players = []
    team_summaries = {}
    seq = 1

    for t_idx, team_names in [(0, TOP_TEAMS), (1, BOT_TEAMS)]:
        table = tables[t_idx]
        for slot_idx, team in enumerate(team_names):
            c0, c1, c2 = slot_idx * 3, slot_idx * 3 + 1, slot_idx * 3 + 2
            team_players = []
            summary = {}
            for row in table:
                left = (row[c0] or "").strip()
                mid = (row[c1] or "").strip()
                right = (row[c2] or "").strip()
                if not left and not mid and not right:
                    continue
                if mid in ("Player", "") and right in ("Salary", ""):
                    continue
                label = left if left in (
                    "No of Players",
                    "No of Overseas Players",
                    "Total money spent",
                    "Retention Deduction",
                    "Salary cap available",
                ) else (
                    mid if mid in (
                        "No of Players",
                        "No of Overseas Players",
                        "Total money spent",
                        "Retention Deduction",
                        "Salary cap available",
                    ) else None
                )
                if label:
                    summary[label] = int(right)
                    continue
                if left == "* = Overseas player" or mid == "* = Overseas player":
                    continue

                is_overseas = left == "*"
                is_traded = "(T)" in mid
                clean_name = mid.replace("(T)", "").strip()
                salary_lakhs = int(right)
                role = RETAINED_ROLE_LOOKUP.get((team, clean_name.lower()))
                assert role is not None, f"Missing retained role for {team}: {clean_name}"
                record = {
                    "id": f"ret-{seq:03d}",
                    "franchiseCode": team,
                    "fullName": clean_name,
                    "rawName": mid,
                    "isOverseas": is_overseas,
                    "isTraded": is_traded,
                    "country": "Overseas" if is_overseas else "India",
                    "role": role,
                    "salaryLakhs": salary_lakhs,
                }
                seq += 1
                team_players.append(record)
                retained_players.append(record)

            # Checksums against PDF bottom summary block
            assert len(team_players) == summary["No of Players"], f"{team} count mismatch"
            assert sum(1 for p in team_players if p["isOverseas"]) == summary["No of Overseas Players"], f"{team} OS mismatch"
            assert sum(p["salaryLakhs"] for p in team_players) == summary["Total money spent"], f"{team} spend mismatch"
            assert (
                summary["Total money spent"]
                + summary["Retention Deduction"]
                + summary["Salary cap available"]
                == 13000
            ), f"{team} cap equation != 13000"

            team_summaries[team] = {
                "franchiseCode": team,
                "retainedCount": summary["No of Players"],
                "overseasCount": summary["No of Overseas Players"],
                "totalSpentLakhs": summary["Total money spent"],
                "retentionDeductionLakhs": summary["Retention Deduction"],
                "salaryCapAvailableLakhs": summary["Salary cap available"],
                "impliedSalaryCapLakhs": 13000,
            }

    assert len(retained_players) == 184
    return retained_players, team_summaries


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    auction_players, slots = parse_auction()
    retained_players, team_summaries = parse_retained()

    # Cross-dataset overlap verification
    auc_names = {p["fullName"].lower() for p in auction_players}
    ret_names = {p["fullName"].lower() for p in retained_players}
    overlap = sorted(auc_names & ret_names)

    audit = {
        "auctionSourceFile": AUCTION_PDF.name,
        "retainedSourceFile": RETAINED_PDF.name,
        "auctionPlayerCount": len(auction_players),
        "slotCount": len(slots),
        "retainedPlayerCount": len(retained_players),
        "impliedRetainedSalaryCapLakhs": 13000,
        "duplicateAuctionNames": [],
        "duplicateRetainedNames": [],
        "crossListOverlap": overlap,
        "notes": [
            "TATA_IPL_2027_-_Retained_Player_List.pdf specifies an implied salary cap of 13,000 Lakhs (₹130.00 Cr) per franchise, including Retention Deduction for CSK (200L), DC (550L), and KKR (600L).",
            "All 184 retained player roles (BATTER, WICKETKEEPER, ALL-ROUNDER, BOWLER) are mapped from the verified squad role classification; overseas origin uses '*' from the PDF ('Overseas'/'India').",
            "TATA_IPL_2027_Auction_List_3rd_December.pdf includes 2 Associate players (Andries Gous, Amshi de Silva) and 33 players with blank bowling style.",
        ],
        "teamSummaries": team_summaries,
    }

    (OUT_DIR / "auction_players.json").write_text(json.dumps(auction_players, indent=2), encoding="utf-8")
    (OUT_DIR / "player_slots.json").write_text(json.dumps(slots, indent=2), encoding="utf-8")
    (OUT_DIR / "retained_players.json").write_text(json.dumps(retained_players, indent=2), encoding="utf-8")
    (OUT_DIR / "dataset_audit.json").write_text(json.dumps(audit, indent=2), encoding="utf-8")

    # Also write clean CSV snapshots for reference / admin import testing
    with open(OUT_DIR / "auction_players.csv", "w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=list(auction_players[0].keys()))
        writer.writeheader()
        writer.writerows(auction_players)

    with open(OUT_DIR / "retained_players.csv", "w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=list(retained_players[0].keys()))
        writer.writeheader()
        writer.writerows(retained_players)

    print("SUCCESSFULLY GENERATED VERIFIED DATASETS IN:", OUT_DIR)
    print(f"  Auction players: {len(auction_players)} across {len(slots)} slots")
    print(f"  Retained players: {len(retained_players)} across {len(team_summaries)} franchises")
    print(f"  Cross-list overlaps: {len(overlap)}")


if __name__ == "__main__":
    main()
