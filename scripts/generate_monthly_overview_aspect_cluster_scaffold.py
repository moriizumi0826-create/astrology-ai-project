from __future__ import annotations

import argparse
import csv
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
FIELDNAMES = [
    "Template_ID",
    "Cluster_ID",
    "Month_ID",
    "Event_Type",
    "Valid_From",
    "Peak_At",
    "Valid_To",
    "Carryover_Flag",
    "Participating_Planets",
    "Sign_Signature",
    "Aspect_Signature",
    "Max_Orb",
    "Min_Planet_Count",
    "Moon_Eligibility",
    "Anchor_Planet",
    "Anchor_Solar_House",
    "Anchor_Natal_House",
    "Personalization_Mode",
    "House_Token_Planets",
    "Date_Source",
    "Date_Key",
    "Date_Precision",
    "Selection_Group",
    "Supersedes_Cluster_IDs",
    "Section_Order",
    "Priority",
    "Title",
    "Paragraph_Template",
    "Tags",
    "Active_Flag",
]

CLUSTER_DEFINITIONS: dict[str, list[dict[str, object]]] = {
    "2026-09": [
        {
            "Cluster_ID": "2026_09_OPENING_FOUR_PLANET_NETWORK",
            "Event_Type": "aspect_cluster",
            "Valid_From": "2026-09-01T00:00:00+09:00",
            "Peak_At": "2026-09-01T07:17:00+09:00",
            "Valid_To": "2026-09-03T23:59:59+09:00",
            "Carryover_Flag": 0,
            "Participating_Planets": "MERCURY|MARS|JUPITER|SATURN",
            "Sign_Signature": "MERCURY:VIRGO|MARS:CANCER|JUPITER:LEO|SATURN:ARIES",
            "Aspect_Signature": (
                "JUPITER-SATURN:120|MARS-SATURN:90|MERCURY-MARS:60"
            ),
            "Max_Orb": 2,
            "Min_Planet_Count": 4,
            "Moon_Eligibility": "not_applicable",
            "Anchor_Planet": "SATURN",
            "Personalization_Mode": "anchor_house",
            "House_Token_Planets": "MERCURY|MARS|JUPITER|SATURN",
            "Date_Source": "swiss_ephemeris",
            "Date_Key": "COMPOSITE:OPENING_FOUR_PLANET_NETWORK:2026-09-01",
            "Date_Precision": "exact_day",
            "Selection_Group": "SEP_OPENING_STRUCTURE",
            "Supersedes_Cluster_IDs": "",
            "Section_Order": 20,
            "Priority": 100,
            "Tags": "aspect_cluster;mercury;mars;jupiter;saturn;opening_network",
        },
        {
            "Cluster_ID": "2026_09_MERCURY_OUTER_NETWORK",
            "Event_Type": "aspect_cluster",
            "Valid_From": "2026-09-12T00:00:00+09:00",
            "Peak_At": "2026-09-13T00:58:00+09:00",
            "Valid_To": "2026-09-15T23:59:59+09:00",
            "Carryover_Flag": 0,
            "Participating_Planets": "MERCURY|URANUS|NEPTUNE|PLUTO",
            "Sign_Signature": (
                "MERCURY:LIBRA|URANUS:GEMINI|NEPTUNE:ARIES|PLUTO:AQUARIUS"
            ),
            "Aspect_Signature": (
                "MERCURY-PLUTO:120|MERCURY-NEPTUNE:180|MERCURY-URANUS:120"
            ),
            "Max_Orb": 2,
            "Min_Planet_Count": 4,
            "Moon_Eligibility": "not_applicable",
            "Anchor_Planet": "MERCURY",
            "Personalization_Mode": "anchor_house",
            "House_Token_Planets": "MERCURY|URANUS|NEPTUNE|PLUTO",
            "Date_Source": "swiss_ephemeris",
            "Date_Key": (
                "MERCURY:PLUTO:120:2026-09-13|MERCURY:URANUS:120:2026-09-14"
            ),
            "Date_Precision": "around_day",
            "Selection_Group": "SEP_MERCURY_OUTER_NETWORK",
            "Supersedes_Cluster_IDs": "",
            "Section_Order": 40,
            "Priority": 100,
            "Tags": "aspect_cluster;mercury;uranus;neptune;pluto;retrograde_context",
        },
        {
            "Cluster_ID": "2026_09_VENUS_PLUTO_SQUARE",
            "Event_Type": "aspect_cluster",
            "Valid_From": "2026-09-14T00:00:00+09:00",
            "Peak_At": "2026-09-16T03:34:00+09:00",
            "Valid_To": "2026-09-18T23:59:59+09:00",
            "Carryover_Flag": 0,
            "Participating_Planets": "VENUS|PLUTO",
            "Sign_Signature": "VENUS:SCORPIO|PLUTO:AQUARIUS",
            "Aspect_Signature": "VENUS-PLUTO:90",
            "Max_Orb": 3,
            "Min_Planet_Count": 2,
            "Moon_Eligibility": "not_applicable",
            "Anchor_Planet": "VENUS",
            "Personalization_Mode": "anchor_house",
            "House_Token_Planets": "VENUS|PLUTO",
            "Date_Source": "swiss_ephemeris",
            "Date_Key": "VENUS:PLUTO:90:2026-09-16",
            "Date_Precision": "exact_day",
            "Selection_Group": "SEP_VALUES_POWER",
            "Supersedes_Cluster_IDs": "",
            "Section_Order": 50,
            "Priority": 90,
            "Tags": "square;venus;pluto;values;relationships",
        },
        {
            "Cluster_ID": "2026_09_FULL_MOON_OUTER_NETWORK",
            "Event_Type": "aspect_cluster",
            "Valid_From": "2026-09-26T00:00:00+09:00",
            "Peak_At": "2026-09-27T01:49:00+09:00",
            "Valid_To": "2026-09-29T23:59:59+09:00",
            "Carryover_Flag": 0,
            "Participating_Planets": "SUN|MOON|URANUS|NEPTUNE|PLUTO",
            "Sign_Signature": (
                "SUN:LIBRA|MOON:ARIES|URANUS:GEMINI|NEPTUNE:ARIES|PLUTO:AQUARIUS"
            ),
            "Aspect_Signature": (
                "SUN-NEPTUNE:180|SUN-PLUTO:120|MOON-NEPTUNE:0|"
                "MOON-PLUTO:60|SUN-MOON:180|MOON-URANUS:60|SUN-URANUS:120"
            ),
            "Max_Orb": 3,
            "Min_Planet_Count": 5,
            "Moon_Eligibility": "lunation_plus_planet",
            "Anchor_Planet": "SUN",
            "Personalization_Mode": "anchor_house",
            "House_Token_Planets": "SUN|MOON|URANUS|NEPTUNE|PLUTO",
            "Date_Source": "swiss_ephemeris",
            "Date_Key": "FULL_MOON:2026-09-27|SUN:URANUS:120:2026-09-29",
            "Date_Precision": "exact_day",
            "Selection_Group": "SEP_FULL_MOON_OUTER_NETWORK",
            "Supersedes_Cluster_IDs": "",
            "Section_Order": 80,
            "Priority": 100,
            "Tags": "full_moon;sun;moon;uranus;neptune;pluto;outer_network",
        },
        {
            "Cluster_ID": "2026_09_MONTH_END_TSQUARE_BUILDING",
            "Event_Type": "aspect_cluster",
            "Valid_From": "2026-09-30T00:00:00+09:00",
            "Peak_At": "2026-10-02T18:14:00+09:00",
            "Valid_To": "2026-09-30T23:59:59+09:00",
            "Carryover_Flag": 0,
            "Participating_Planets": "MERCURY|MARS|PLUTO",
            "Sign_Signature": "MERCURY:SCORPIO|MARS:LEO|PLUTO:AQUARIUS",
            "Aspect_Signature": (
                "MERCURY-MARS:90|MERCURY-PLUTO:90|MARS-PLUTO:180"
            ),
            "Max_Orb": 3,
            "Min_Planet_Count": 3,
            "Moon_Eligibility": "not_applicable",
            "Anchor_Planet": "MERCURY",
            "Personalization_Mode": "anchor_house",
            "House_Token_Planets": "MERCURY|MARS|PLUTO",
            "Date_Source": "swiss_ephemeris",
            "Date_Key": (
                "MERCURY:MARS:90:2026-10-02|MARS:PLUTO:180:2026-10-03"
            ),
            "Date_Precision": "month_end",
            "Selection_Group": "SEP_MONTH_END_PRESSURE",
            "Supersedes_Cluster_IDs": "",
            "Section_Order": 95,
            "Priority": 100,
            "Tags": "t_square;mercury;mars;pluto;builds_into_2026-10",
        },
    ],
    "2026-10": [
        {
            "Cluster_ID": "2026_10_OPENING_TSQUARE_COMPLETION",
            "Event_Type": "aspect_cluster",
            "Valid_From": "2026-10-01T00:00:00+09:00",
            "Peak_At": "2026-10-02T18:14:00+09:00",
            "Valid_To": "2026-10-04T23:59:59+09:00",
            "Carryover_Flag": 1,
            "Participating_Planets": "MERCURY|MARS|PLUTO",
            "Sign_Signature": "MERCURY:SCORPIO|MARS:LEO|PLUTO:AQUARIUS",
            "Aspect_Signature": (
                "MERCURY-MARS:90|MERCURY-PLUTO:90|MARS-PLUTO:180"
            ),
            "Max_Orb": 3,
            "Min_Planet_Count": 3,
            "Moon_Eligibility": "not_applicable",
            "Anchor_Planet": "MERCURY",
            "Personalization_Mode": "anchor_house",
            "House_Token_Planets": "MERCURY|MARS|PLUTO",
            "Date_Source": "swiss_ephemeris",
            "Date_Key": (
                "MERCURY:MARS:90:2026-10-02|MARS:PLUTO:180:2026-10-03"
            ),
            "Date_Precision": "exact_day",
            "Selection_Group": "OCT_OPENING_PRESSURE",
            "Supersedes_Cluster_IDs": "2026_09_MONTH_END_TSQUARE_BUILDING",
            "Section_Order": 10,
            "Priority": 100,
            "Tags": "t_square;mercury;mars;pluto;carryover;completion",
        },
        {
            "Cluster_ID": "2026_10_MERCURY_VENUS_RETROGRADE_CONJUNCTION",
            "Event_Type": "aspect_cluster",
            "Valid_From": "2026-10-06T00:00:00+09:00",
            "Peak_At": "2026-10-07T09:10:00+09:00",
            "Valid_To": "2026-10-08T23:59:59+09:00",
            "Carryover_Flag": 0,
            "Participating_Planets": "MERCURY|VENUS",
            "Sign_Signature": "MERCURY:SCORPIO|VENUS:SCORPIO",
            "Aspect_Signature": "MERCURY-VENUS:0",
            "Max_Orb": 3,
            "Min_Planet_Count": 2,
            "Moon_Eligibility": "not_applicable",
            "Anchor_Planet": "VENUS",
            "Personalization_Mode": "anchor_house",
            "House_Token_Planets": "MERCURY|VENUS",
            "Date_Source": "swiss_ephemeris",
            "Date_Key": "MERCURY:VENUS:0:2026-10-07",
            "Date_Precision": "exact_day",
            "Selection_Group": "OCT_RETROGRADE_DIALOGUE",
            "Supersedes_Cluster_IDs": "",
            "Section_Order": 30,
            "Priority": 90,
            "Tags": "conjunction;mercury;venus;venus_retrograde;review",
        },
        {
            "Cluster_ID": "2026_10_VENUS_PLUTO_RETROGRADE_SQUARE",
            "Event_Type": "aspect_cluster",
            "Valid_From": "2026-10-18T00:00:00+09:00",
            "Peak_At": "2026-10-20T15:56:00+09:00",
            "Valid_To": "2026-10-22T23:59:59+09:00",
            "Carryover_Flag": 0,
            "Participating_Planets": "VENUS|PLUTO",
            "Sign_Signature": "VENUS:SCORPIO|PLUTO:AQUARIUS",
            "Aspect_Signature": "VENUS-PLUTO:90",
            "Max_Orb": 3,
            "Min_Planet_Count": 2,
            "Moon_Eligibility": "not_applicable",
            "Anchor_Planet": "VENUS",
            "Personalization_Mode": "anchor_house",
            "House_Token_Planets": "VENUS|PLUTO",
            "Date_Source": "swiss_ephemeris",
            "Date_Key": "VENUS:PLUTO:90:2026-10-20",
            "Date_Precision": "exact_day",
            "Selection_Group": "OCT_VALUES_POWER_REVIEW",
            "Supersedes_Cluster_IDs": "",
            "Section_Order": 55,
            "Priority": 90,
            "Tags": "square;venus;pluto;venus_retrograde;pluto_direct;review",
        },
        {
            "Cluster_ID": "2026_10_SUN_VENUS_CONJUNCTION",
            "Event_Type": "aspect_cluster",
            "Valid_From": "2026-10-23T00:00:00+09:00",
            "Peak_At": "2026-10-24T12:44:00+09:00",
            "Valid_To": "2026-10-25T23:59:59+09:00",
            "Carryover_Flag": 0,
            "Participating_Planets": "SUN|VENUS",
            "Sign_Signature": "SUN:SCORPIO|VENUS:SCORPIO",
            "Aspect_Signature": "SUN-VENUS:0",
            "Max_Orb": 3,
            "Min_Planet_Count": 2,
            "Moon_Eligibility": "not_applicable",
            "Anchor_Planet": "SUN",
            "Personalization_Mode": "anchor_house",
            "House_Token_Planets": "SUN|VENUS",
            "Date_Source": "swiss_ephemeris",
            "Date_Key": "SUN:VENUS:0:2026-10-24",
            "Date_Precision": "exact_day",
            "Selection_Group": "OCT_SOLAR_VENUS_PIVOT",
            "Supersedes_Cluster_IDs": "",
            "Section_Order": 70,
            "Priority": 95,
            "Tags": "conjunction;sun;venus;venus_retrograde;turning_point",
        },
        {
            "Cluster_ID": "2026_10_FULL_MOON_OUTER_NETWORK",
            "Event_Type": "aspect_cluster",
            "Valid_From": "2026-10-26T00:00:00+09:00",
            "Peak_At": "2026-10-26T13:12:00+09:00",
            "Valid_To": "2026-10-28T23:59:59+09:00",
            "Carryover_Flag": 0,
            "Participating_Planets": "SUN|MOON|URANUS|NEPTUNE|PLUTO",
            "Sign_Signature": (
                "SUN:SCORPIO|MOON:TAURUS|URANUS:GEMINI|"
                "NEPTUNE:ARIES|PLUTO:AQUARIUS"
            ),
            "Aspect_Signature": (
                "SUN-MOON:180|SUN-PLUTO:90|MOON-PLUTO:90|"
                "SUN-NEPTUNE:150|SUN-URANUS:150"
            ),
            "Max_Orb": 3,
            "Min_Planet_Count": 5,
            "Moon_Eligibility": "lunation_plus_planet",
            "Anchor_Planet": "SUN",
            "Personalization_Mode": "anchor_house",
            "House_Token_Planets": "SUN|MOON|URANUS|NEPTUNE|PLUTO",
            "Date_Source": "swiss_ephemeris",
            "Date_Key": (
                "FULL_MOON:2026-10-26|SUN:PLUTO:90:2026-10-26|"
                "SUN:URANUS:150:2026-10-28"
            ),
            "Date_Precision": "around_day",
            "Selection_Group": "OCT_FULL_MOON_OUTER_NETWORK",
            "Supersedes_Cluster_IDs": "",
            "Section_Order": 80,
            "Priority": 100,
            "Tags": "full_moon;t_square;sun;moon;uranus;neptune;pluto",
        },
    ],
    "2026-11": [
        {
            "Cluster_ID": "2026_11_SUN_MERCURY_RETROGRADE_CONJUNCTION",
            "Event_Type": "aspect_cluster",
            "Valid_From": "2026-11-03T00:00:00+09:00",
            "Peak_At": "2026-11-04T23:24:19+09:00",
            "Valid_To": "2026-11-06T23:59:59+09:00",
            "Carryover_Flag": 0,
            "Participating_Planets": "SUN|MERCURY",
            "Sign_Signature": "SUN:SCORPIO|MERCURY:SCORPIO",
            "Aspect_Signature": "SUN-MERCURY:0",
            "Max_Orb": 3,
            "Min_Planet_Count": 2,
            "Moon_Eligibility": "not_applicable",
            "Anchor_Planet": "SUN",
            "Personalization_Mode": "anchor_house",
            "House_Token_Planets": "SUN|MERCURY",
            "Date_Source": "swiss_ephemeris",
            "Date_Key": "SUN:MERCURY:0:2026-11-04",
            "Date_Precision": "around_day",
            "Selection_Group": "NOV_REVIEW_FOCUS",
            "Supersedes_Cluster_IDs": "",
            "Section_Order": 60,
            "Priority": 95,
            "Tags": "conjunction;sun;mercury;mercury_retrograde;review",
        },
        {
            "Cluster_ID": "2026_11_SUN_MARS_JUPITER_SQUARE_NETWORK",
            "Event_Type": "aspect_cluster",
            "Valid_From": "2026-11-15T00:00:00+09:00",
            "Peak_At": "2026-11-18T18:38:40+09:00",
            "Valid_To": "2026-11-20T23:59:59+09:00",
            "Carryover_Flag": 0,
            "Participating_Planets": "SUN|MARS|JUPITER",
            "Sign_Signature": "SUN:SCORPIO|MARS:LEO|JUPITER:LEO",
            "Aspect_Signature": "SUN-JUPITER:90|SUN-MARS:90|MARS-JUPITER:0",
            "Max_Orb": 3,
            "Min_Planet_Count": 3,
            "Moon_Eligibility": "not_applicable",
            "Anchor_Planet": "SUN",
            "Personalization_Mode": "anchor_house",
            "House_Token_Planets": "SUN|MARS|JUPITER",
            "Date_Source": "swiss_ephemeris",
            "Date_Key": "SUN:JUPITER:90:2026-11-18|SUN:MARS:90:2026-11-20|MARS:JUPITER:0:2026-11-16",
            "Date_Precision": "around_day",
            "Selection_Group": "NOV_GROWTH_AND_CAPACITY",
            "Supersedes_Cluster_IDs": "",
            "Section_Order": 70,
            "Priority": 100,
            "Tags": "square;conjunction;sun;mars;jupiter;capacity",
        },
        {
            "Cluster_ID": "2026_11_FULL_MOON_OUTER_NETWORK",
            "Event_Type": "aspect_cluster",
            "Valid_From": "2026-11-24T00:00:00+09:00",
            "Peak_At": "2026-11-24T23:53:36+09:00",
            "Valid_To": "2026-11-26T23:59:59+09:00",
            "Carryover_Flag": 0,
            "Participating_Planets": "SUN|MOON|URANUS|NEPTUNE|PLUTO",
            "Sign_Signature": "SUN:SAGITTARIUS|MOON:GEMINI|URANUS:GEMINI|NEPTUNE:ARIES|PLUTO:AQUARIUS",
            "Aspect_Signature": "SUN-MOON:180|SUN-URANUS:180|SUN-NEPTUNE:120|SUN-PLUTO:60",
            "Max_Orb": 3,
            "Min_Planet_Count": 5,
            "Moon_Eligibility": "lunation_plus_planet",
            "Anchor_Planet": "SUN",
            "Personalization_Mode": "anchor_house",
            "House_Token_Planets": "SUN|MOON|URANUS|NEPTUNE|PLUTO",
            "Date_Source": "swiss_ephemeris",
            "Date_Key": "FULL_MOON:2026-11-24|SUN:URANUS:180:2026-11-26|SUN:NEPTUNE:120:2026-11-24|SUN:PLUTO:60:2026-11-26",
            "Date_Precision": "around_day",
            "Selection_Group": "NOV_FULL_MOON_OUTER_NETWORK",
            "Supersedes_Cluster_IDs": "",
            "Section_Order": 80,
            "Priority": 105,
            "Tags": "full_moon;opposition;sun;moon;uranus;neptune;pluto",
        },
    ],
    "2026-12": [
        {
            "Cluster_ID": "2026_12_MERCURY_MARS_URANUS_TSQUARE",
            "Event_Type": "aspect_cluster",
            "Valid_From": "2026-12-08T00:00:00+09:00",
            "Peak_At": "2026-12-08T19:29:11+09:00",
            "Valid_To": "2026-12-10T23:59:59+09:00",
            "Carryover_Flag": 0,
            "Participating_Planets": "MERCURY|MARS|URANUS",
            "Sign_Signature": "MERCURY:SAGITTARIUS|MARS:VIRGO|URANUS:GEMINI",
            "Aspect_Signature": "MERCURY-URANUS:180|MERCURY-MARS:90|MARS-URANUS:90",
            "Max_Orb": 3,
            "Min_Planet_Count": 3,
            "Moon_Eligibility": "not_applicable",
            "Anchor_Planet": "MERCURY",
            "Personalization_Mode": "anchor_house",
            "House_Token_Planets": "MERCURY|MARS|URANUS",
            "Date_Source": "swiss_ephemeris",
            "Date_Key": "MERCURY:URANUS:180:2026-12-08|MERCURY:MARS:90:2026-12-09",
            "Date_Precision": "exact_day",
            "Selection_Group": "DEC_MERCURY_MARS_URANUS_TSQUARE",
            "Supersedes_Cluster_IDs": "",
            "Section_Order": 60,
            "Priority": 100,
            "Tags": "t_square;mercury;mars;uranus",
        },
        {
            "Cluster_ID": "2026_12_FULL_MOON_NEPTUNE_TSQUARE",
            "Event_Type": "aspect_cluster",
            "Valid_From": "2026-12-23T00:00:00+09:00",
            "Peak_At": "2026-12-24T10:28:16+09:00",
            "Valid_To": "2026-12-25T23:59:59+09:00",
            "Carryover_Flag": 0,
            "Participating_Planets": "SUN|MOON|NEPTUNE",
            "Sign_Signature": "SUN:CAPRICORN|MOON:CANCER|NEPTUNE:ARIES",
            "Aspect_Signature": "SUN-MOON:180|SUN-NEPTUNE:90|MOON-NEPTUNE:90",
            "Max_Orb": 3,
            "Min_Planet_Count": 3,
            "Moon_Eligibility": "lunation_plus_planet",
            "Anchor_Planet": "SUN",
            "Personalization_Mode": "anchor_house",
            "House_Token_Planets": "SUN|MOON|NEPTUNE",
            "Date_Source": "swiss_ephemeris",
            "Date_Key": "FULL_MOON:2026-12-24|SUN:NEPTUNE:90:2026-12-23",
            "Date_Precision": "exact_day",
            "Selection_Group": "DEC_FULL_MOON_NEPTUNE_TSQUARE",
            "Supersedes_Cluster_IDs": "",
            "Section_Order": 70,
            "Priority": 100,
            "Tags": "full_moon;t_square;sun;moon;neptune",
        },
        {
            "Cluster_ID": "2026_12_SUN_MERCURY_SATURN_MARS_NETWORK",
            "Event_Type": "aspect_cluster",
            "Valid_From": "2026-12-29T00:00:00+09:00",
            "Peak_At": "2026-12-31T08:54:35+09:00",
            "Valid_To": "2026-12-31T23:59:59+09:00",
            "Carryover_Flag": 0,
            "Participating_Planets": "SUN|MERCURY|SATURN|MARS",
            "Sign_Signature": "SUN:CAPRICORN|MERCURY:CAPRICORN|SATURN:ARIES|MARS:VIRGO",
            "Aspect_Signature": (
                "SUN-MERCURY:0|MERCURY-SATURN:90|SUN-SATURN:90|"
                "SUN-MARS:120|MERCURY-MARS:120"
            ),
            "Max_Orb": 3,
            "Min_Planet_Count": 4,
            "Moon_Eligibility": "not_applicable",
            "Anchor_Planet": "MERCURY",
            "Personalization_Mode": "anchor_house",
            "House_Token_Planets": "SUN|MERCURY|SATURN|MARS",
            "Date_Source": "swiss_ephemeris",
            "Date_Key": (
                "MERCURY:SATURN:90:2026-12-31|SUN:SATURN:90:2026-12-30|"
                "SUN:MARS:120:2026-12-31"
            ),
            "Date_Precision": "exact_day",
            "Selection_Group": "DEC_SUN_MERCURY_SATURN_MARS_NETWORK",
            "Supersedes_Cluster_IDs": "",
            "Section_Order": 80,
            "Priority": 100,
            "Tags": "conjunction;square;trine;sun;mercury;saturn;mars",
        },
    ],
    "2027-01": [
        {
            "Cluster_ID": "2027_01_SUN_MERCURY_MARS_TRINE",
            "Event_Type": "aspect_cluster",
            "Valid_From": "2027-01-01T00:00:00+09:00",
            "Peak_At": "2027-01-02T02:07:30+09:00",
            "Valid_To": "2027-01-03T23:59:59+09:00",
            "Carryover_Flag": 0,
            "Participating_Planets": "SUN|MERCURY|MARS",
            "Sign_Signature": "SUN:CAPRICORN|MERCURY:CAPRICORN|MARS:VIRGO",
            "Aspect_Signature": "SUN-MERCURY:0|MERCURY-MARS:120|SUN-MARS:120",
            "Max_Orb": 3,
            "Min_Planet_Count": 3,
            "Moon_Eligibility": "not_applicable",
            "Anchor_Planet": "MERCURY",
            "Personalization_Mode": "anchor_house",
            "House_Token_Planets": "SUN|MERCURY|MARS",
            "Date_Source": "swiss_ephemeris",
            "Date_Key": "SUN:MERCURY:0:2027-01-02|MERCURY:MARS:120:2027-01-01",
            "Date_Precision": "exact_day",
            "Selection_Group": "JAN_SUN_MERCURY_MARS_TRINE",
            "Supersedes_Cluster_IDs": "",
            "Section_Order": 60,
            "Priority": 100,
            "Tags": "conjunction;trine;sun;mercury;mars",
        },
        {
            "Cluster_ID": "2027_01_FULL_MOON_URANUS_NEPTUNE_NETWORK",
            "Event_Type": "aspect_cluster",
            "Valid_From": "2027-01-21T00:00:00+09:00",
            "Peak_At": "2027-01-22T21:17:21+09:00",
            "Valid_To": "2027-01-24T23:59:59+09:00",
            "Carryover_Flag": 0,
            "Participating_Planets": "SUN|MOON|URANUS|NEPTUNE",
            "Sign_Signature": "SUN:AQUARIUS|MOON:LEO|URANUS:GEMINI|NEPTUNE:ARIES",
            "Aspect_Signature": "SUN-MOON:180|SUN-URANUS:120|SUN-NEPTUNE:60",
            "Max_Orb": 3,
            "Min_Planet_Count": 4,
            "Moon_Eligibility": "lunation_plus_planet",
            "Anchor_Planet": "SUN",
            "Personalization_Mode": "anchor_house",
            "House_Token_Planets": "SUN|MOON|URANUS|NEPTUNE",
            "Date_Source": "swiss_ephemeris",
            "Date_Key": "FULL_MOON:2027-01-22",
            "Date_Precision": "exact_day",
            "Selection_Group": "JAN_FULL_MOON_URANUS_NEPTUNE_NETWORK",
            "Supersedes_Cluster_IDs": "",
            "Section_Order": 70,
            "Priority": 100,
            "Tags": "full_moon;opposition;trine;sextile;sun;moon;uranus;neptune",
        },
        {
            "Cluster_ID": "2027_01_MERCURY_VENUS_JUPITER_AXIS",
            "Event_Type": "aspect_cluster",
            "Valid_From": "2027-01-27T00:00:00+09:00",
            "Peak_At": "2027-01-28T01:37:14+09:00",
            "Valid_To": "2027-01-30T23:59:59+09:00",
            "Carryover_Flag": 0,
            "Participating_Planets": "MERCURY|VENUS|JUPITER",
            "Sign_Signature": "MERCURY:AQUARIUS|VENUS:SAGITTARIUS|JUPITER:LEO",
            "Aspect_Signature": "MERCURY-JUPITER:180|VENUS-JUPITER:120|MERCURY-VENUS:60",
            "Max_Orb": 3,
            "Min_Planet_Count": 3,
            "Moon_Eligibility": "not_applicable",
            "Anchor_Planet": "MERCURY",
            "Personalization_Mode": "anchor_house",
            "House_Token_Planets": "MERCURY|VENUS|JUPITER",
            "Date_Source": "swiss_ephemeris",
            "Date_Key": "MERCURY:JUPITER:180:2027-01-28|VENUS:JUPITER:120:2027-01-29",
            "Date_Precision": "exact_day",
            "Selection_Group": "JAN_MERCURY_VENUS_JUPITER_AXIS",
            "Supersedes_Cluster_IDs": "",
            "Section_Order": 80,
            "Priority": 100,
            "Tags": "opposition;trine;sextile;mercury;venus;jupiter",
        },
    ],
}


def build_rows(year: int, month: int) -> list[dict[str, object]]:
    month_id = f"{year:04d}-{month:02d}"
    definitions = CLUSTER_DEFINITIONS.get(month_id)
    if definitions is None:
        raise ValueError(f"No approved aspect-cluster definitions for {month_id}")

    rows: list[dict[str, object]] = []
    for definition in definitions:
        cluster_id = str(definition["Cluster_ID"])
        for solar_house in range(1, 13):
            for natal_house in range(1, 13):
                rows.append(
                    {
                        "Template_ID": (
                            f"{cluster_id}_S{solar_house:02d}_N{natal_house:02d}"
                        ),
                        "Cluster_ID": cluster_id,
                        "Month_ID": month_id,
                        **{
                            key: value
                            for key, value in definition.items()
                            if key != "Cluster_ID"
                        },
                        "Anchor_Solar_House": solar_house,
                        "Anchor_Natal_House": natal_house,
                        "Title": "",
                        "Paragraph_Template": "",
                        "Active_Flag": 0,
                    }
                )
    return [{column: row[column] for column in FIELDNAMES} for row in rows]


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Generate an inactive monthly overview aspect-cluster scaffold."
    )
    parser.add_argument("year", type=int)
    parser.add_argument("month", type=int, choices=range(1, 13))
    parser.add_argument("--database-dir", type=Path, default=ROOT / "database")
    parser.add_argument("--output", type=Path)
    parser.add_argument("--force", action="store_true")
    args = parser.parse_args()

    output = args.output or (
        args.database_dir
        / f"M_Monthly_Overview_Aspect_Clusters_{args.year:04d}_{args.month:02d}.csv"
    )
    output = output.resolve()
    if output.exists() and not args.force:
        print(f"Refusing to overwrite existing file without --force: {output}")
        return 1

    rows = build_rows(args.year, args.month)
    output.parent.mkdir(parents=True, exist_ok=True)
    with output.open("w", encoding="utf-8-sig", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=FIELDNAMES, lineterminator="\r\n")
        writer.writeheader()
        writer.writerows(rows)
    print(f"wrote {len(rows)} inactive rows to {output}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
